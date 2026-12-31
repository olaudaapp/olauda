//! The native apps' Home Screen widgets, which show a member's lessons, tasks
//! and holidays while the app is closed. They fetch what they show themselves,
//! so a cancellation reaches them without anyone opening the app.
//!
//! The app's session stays out of their reach: they have a token of their own,
//! which opens nothing but these timelines. The app makes it up and registers
//! it whenever it opens. It ends with the session, or once the app has not
//! been opened for a while.

mod texts;
mod timeline;

use crate::{
    common::{locale::Locale, validated_json::ValidatedJson},
    error::{AppError, AppResult},
    holidays::{dto::HolidayDto, service::HolidayService},
    identity::{
        ended_sessions,
        extractors::{AuthUser, bearer_token},
    },
    items::service::{GetItemsFilter, ItemsService},
    schedule::{
        service::ScheduleService,
        timetable::{Timetables, weeks_between},
    },
    state::AppState,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
};
use chrono::{Days, NaiveDate};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use sqlx::PgConnection;
use texts::{Clock, Texts};
use timeline::{Exam, SCHEDULE_WEEKS, School, Task, WidgetTimeline};
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;
use validator::Validate;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(register_widgets))
        .routes(routes!(get_widget_timeline))
}

/// 32 random bytes in base64url, without padding.
const TOKEN_CHARS: usize = 43;

#[derive(Deserialize, Validate, ToSchema)]
struct WidgetRegistration {
    /// 32 random bytes in base64url, made up by this installation.
    #[validate(length(equal = 43))]
    token: String,
}

fn is_well_formed(token: &str) -> bool {
    token.len() == TOKEN_CHARS
        && token
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}

/// Lets the widgets of this installation read with the token, in place of the
/// one before. Registering the same one again keeps it from running out.
#[utoipa::path(put, path = "/user/widgets", tag = "user", request_body = WidgetRegistration, responses((status = 204)))]
async fn register_widgets(
    State(state): State<AppState>,
    user: AuthUser,
    ValidatedJson(registration): ValidatedJson<WidgetRegistration>,
) -> AppResult<StatusCode> {
    if user.web_session.is_some() {
        return Err(AppError::forbidden("Native session required"));
    }
    if !is_well_formed(&registration.token) {
        return Err(AppError::bad_request("Invalid widget token"));
    }
    let token_hash = Sha256::digest(registration.token.as_bytes());
    let mut tx = state.db.begin().await?;
    // An app signed in anew may still have the token of the sign-in before.
    sqlx::query!(
        r#"DELETE FROM widget_tokens
           WHERE renewed_at < now() - interval '30 days'
              OR (token_hash = $1 AND session_id <> $2)"#,
        &token_hash[..],
        user.session_id
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query!(
        r#"INSERT INTO widget_tokens (session_id, user_id, token_hash)
           VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET
               token_hash = EXCLUDED.token_hash, renewed_at = now()
           WHERE widget_tokens.user_id = EXCLUDED.user_id"#,
        user.session_id,
        user.user_id,
        &token_hash[..]
    )
    .execute(&mut *tx)
    .await?;
    if ended_sessions::has_ended(&mut *tx, user.session_id).await? {
        return Err(AppError::TokenExpired);
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The widgets of ended sessions read nothing more.
pub async fn forget_tokens(db: &mut PgConnection, ended_sessions: &[Uuid]) -> AppResult<()> {
    sqlx::query!(
        r#"DELETE FROM widget_tokens WHERE session_id = ANY($1)"#,
        ended_sessions
    )
    .execute(db)
    .await?;
    Ok(())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
enum WidgetKind {
    Holidays,
    Schedule,
    Tasks,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
struct WidgetQuery {
    group_id: Uuid,
    /// The app's language on this device.
    language: Locale,
    /// Whether the device shows the time with AM and PM.
    #[serde(default)]
    hour12: bool,
}

/// What a widget shows from now on, for as far ahead as is known.
///
/// `401` means the token opens nothing anymore, `404` that its owner cannot
/// open this group.
#[utoipa::path(
    get,
    path = "/widgets/{kind}",
    tag = "widgets",
    params(("kind" = inline(WidgetKind), Path), WidgetQuery),
    responses((status = 200, body = WidgetTimeline)),
)]
async fn get_widget_timeline(
    State(state): State<AppState>,
    Path(kind): Path<WidgetKind>,
    Query(query): Query<WidgetQuery>,
    headers: HeaderMap,
) -> AppResult<Json<WidgetTimeline>> {
    let token = bearer_token(&headers)
        .filter(|token| is_well_formed(token))
        .ok_or(AppError::AuthRequired)?;
    let member = member(&state, token, query.group_id).await?;
    let texts = Texts {
        locale: query.language,
        clock: if query.hour12 {
            Clock::Hours12
        } else {
            Clock::Hours24
        },
    };
    Ok(Json(match kind {
        WidgetKind::Holidays => holidays(&state, member, texts).await?,
        WidgetKind::Schedule => schedule(&state, member, texts).await?,
        WidgetKind::Tasks => tasks(&state, member, texts).await?,
    }))
}

/// Whose widget asks, while they may still open the group.
struct Member {
    user_id: Uuid,
    group_id: Uuid,
    time_zone: String,
    today: NaiveDate,
    personalized: bool,
    has_region: bool,
}

/// Checks what opening the group in the app would: membership, neither the
/// account nor the group banned, and no shutdown. The account's superadmin
/// role reaches nothing here.
async fn member(state: &AppState, token: &str, group_id: Uuid) -> AppResult<Member> {
    let token_hash = Sha256::digest(token.as_bytes());
    let owner = sqlx::query!(
        r#"SELECT t.user_id, (SELECT shutdown FROM access_controls) AS "shutdown!"
           FROM widget_tokens t
           WHERE t.token_hash = $1
             AND t.renewed_at > now() - interval '30 days'
             AND NOT EXISTS (SELECT 1 FROM ended_sessions e WHERE e.session_id = t.session_id)"#,
        &token_hash[..]
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::AuthRequired)?;
    if owner.shutdown {
        return Err(AppError::Shutdown);
    }

    let group = sqlx::query!(
        r#"SELECT g.time_zone, m.personalized,
                  g.holiday_country IS NOT NULL AS "has_region!",
                  (now() AT TIME ZONE g.time_zone)::date AS "today!"
           FROM user_roles m
           JOIN groups g ON g.id = m.tenant_id
           WHERE m.user_id = $1 AND m.tenant_id = $2
             AND g.banned_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = m.user_id)"#,
        owner.user_id,
        group_id
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(AppError::group_not_found)?;

    Ok(Member {
        user_id: owner.user_id,
        group_id,
        time_zone: group.time_zone,
        today: group.today,
        personalized: group.personalized,
        has_region: group.has_region,
    })
}

impl Member {
    /// The group's holidays around the weeks a widget covers.
    async fn holidays(&self, state: &AppState) -> AppResult<Vec<HolidayDto>> {
        // Holidays that ended still explain why today, a weekend, has no school.
        let first = self.today - Days::new(14);
        let last = self.today + Days::new(365);
        HolidayService::from_state(state)
            .group_holidays_between(self.group_id, first, last)
            .await
    }

    fn school(&self, timetables: Timetables, holidays: Vec<HolidayDto>) -> School {
        School {
            group_id: self.group_id,
            time_zone: self.time_zone.clone(),
            today: self.today,
            timetables,
            holidays,
        }
    }

    /// The tasks the member has not checked off, by when they are due.
    async fn open_tasks(&self, state: &AppState) -> AppResult<Vec<Task>> {
        let filter = GetItemsFilter {
            hide_checked: true,
            personalized: self.personalized,
            ..GetItemsFilter::default()
        };
        let list = ItemsService::from_state(state)
            .get_items(self.group_id, self.user_id, filter, false)
            .await?;
        let due: Vec<_> = list.items.iter().map(|item| item.due_date).collect();
        // The database knows every time zone's rules.
        let days = sqlx::query_scalar!(
            r#"SELECT (due.at AT TIME ZONE $2)::date AS "day!"
               FROM unnest($1::timestamptz[]) WITH ORDINALITY AS due(at, n)
               ORDER BY due.n"#,
            &due,
            self.time_zone
        )
        .fetch_all(&state.db)
        .await?;
        Ok(list
            .items
            .into_iter()
            .zip(days)
            .map(|(item, due_on)| Task { item, due_on })
            .collect())
    }
}

async fn holidays(state: &AppState, member: Member, texts: Texts) -> AppResult<WidgetTimeline> {
    let schedules = ScheduleService::from_state(state);
    let (timetables, holidays) = tokio::try_join!(
        schedules.timetables(member.group_id),
        member.holidays(state),
    )?;
    Ok(member
        .school(timetables, holidays)
        .holiday_timeline(texts, member.has_region))
}

async fn schedule(state: &AppState, member: Member, texts: Texts) -> AppResult<WidgetTimeline> {
    let schedules = ScheduleService::from_state(state);
    let last_week = member.today + Days::new(7 * (SCHEDULE_WEEKS - 1));
    let (schedule, changes, tasks, holidays) = tokio::try_join!(
        schedules.member_schedule(member.group_id, member.user_id),
        schedules.get_subs(member.group_id, weeks_between(member.today, last_week)),
        member.open_tasks(state),
        member.holidays(state),
    )?;
    let lessons: Vec<_> = schedule
        .lessons
        .iter()
        .filter(|lesson| schedule.attends(lesson))
        .cloned()
        .collect();
    let exams: Vec<Exam> = tasks.iter().filter_map(Task::as_exam).collect();
    let school = member.school(schedule.timetables, holidays);
    Ok(school.schedule_timeline(texts, &lessons, &changes, &exams))
}

async fn tasks(state: &AppState, member: Member, texts: Texts) -> AppResult<WidgetTimeline> {
    let tasks = member.open_tasks(state).await?;
    Ok(timeline::task_timeline(
        texts,
        member.group_id,
        member.time_zone,
        member.today,
        tasks,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_full_random_token_is_looked_up() {
        assert!(is_well_formed(&"aB3-_".repeat(9)[..TOKEN_CHARS]));
        for raw in ["", "a", &"a".repeat(44), &format!("{}=", "a".repeat(42))] {
            assert!(!is_well_formed(raw), "accepted {raw}");
        }
    }
}
