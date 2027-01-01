//! The scheduled background jobs: what each is for and whether it keeps up.

use super::dto::BackgroundJobDto;
use crate::{
    auth_events, common::event_consumer, error::AppResult, identity::service_api::JobBacklogDto,
    state::AppState,
};

/// A job by the name it is scheduled under, what it is called, and what it
/// does and when what it handles is due.
const TEXTS: [(&str, &str, &str); 20] = [
    (
        "cleanup-web-sessions",
        "Sessions",
        "Deletes web sign-ins once they expire, after 7 days",
    ),
    (
        "cleanup-deleted-accounts",
        "Deleted accounts",
        "Removes what is left 1 hour after the deletion",
    ),
    (
        "cleanup-group-invites",
        "Invite links",
        "Deletes them 28 days after they expired, were used, or were revoked",
    ),
    (
        "cleanup-share-links",
        "Shared links",
        "Deletes links to tasks and notes, and to ask for invites, after 7 days",
    ),
    (
        "cleanup-user-activity",
        "Activity log",
        "Deletes entries older than 28 days",
    ),
    (
        "cleanup-security-events",
        "Security events",
        "Deletes entries older than 90 days",
    ),
    (
        "cleanup-old-items",
        "Tasks",
        "Deletes them 90 days to 2 years after their due date, as the group chose",
    ),
    (
        "cleanup-old-schedule-subs",
        "Schedule changes",
        "Deletes them 90 days to 2 years after their day, as the group chose",
    ),
    (
        "cleanup-old-homework-lessons",
        "Homework answers",
        "Deletes them 1 year after the lesson",
    ),
    (
        "cleanup-recap-days",
        "Recap days",
        "Deletes them 15 days after each day",
    ),
    (
        "cleanup-system-announcements",
        "Announcements",
        "Deletes them once they end",
    ),
    (
        "cleanup-decided-reports",
        "Reports",
        "Deletes them 90 days after the decision",
    ),
    (
        "asset-sweep",
        "Files on Cloudinary",
        "Deletes removed files right away and unused uploads after 24 hours",
    ),
    (
        "late-screening",
        "Unscreened uploads",
        "Screens files again that Google Gemini gave no answer for, and is behind when one waits for more than 1 hour",
    ),
    (
        "database-backup",
        "API database backup",
        "Runs daily, encrypted, kept for 30 days",
    ),
    (
        "cleanup-auth-state",
        "Sign-in data",
        "Deletes expired sign-ins, codes, and checks, and revoked sessions after 7 days",
    ),
    (
        "cleanup-auth-security-events",
        "Sign-in security events",
        "Deletes entries older than 90 days",
    ),
    (
        "auth-database-backup",
        "Authorization server backup",
        "Runs daily, encrypted, kept for 30 days",
    ),
    (
        "auth-event-outbox",
        "Sign-in event outbox",
        "Passes events on to Redis within seconds",
    ),
    (
        "auth-event-consumer",
        "Sign-in event consumer",
        "Applies those events in the API within seconds, and is behind while Redis can’t be reached",
    ),
];

/// Whether each job keeps up, judged by the rows it should already have
/// removed, those that are behind first. That is what the retention promised
/// in the privacy policy depends on, and unlike pg_cron's run history (the
/// `cron` schema) it exists in every environment, including ones without
/// pg_cron.
pub async fn read_background_jobs(state: &AppState) -> AppResult<Vec<BackgroundJobDto>> {
    let local = sqlx::query!(
        r#"SELECT job AS "job!", overdue AS "overdue_count!" FROM background_job_backlog()"#
    )
    .fetch_all(&state.db);
    let (local, remote, event_backlog) = tokio::join!(
        local,
        state
            .auth_server
            .get::<Vec<JobBacklogDto>>("/background-jobs"),
        event_consumer::overdue_count(&state.event_broker, auth_events::SUBSCRIPTION)
    );
    // A broker that cannot be asked counts as behind.
    let event_backlog = event_backlog.unwrap_or_else(|err| {
        tracing::warn!("Event broker not reachable for the backlog: {err}");
        1
    });

    let local = local?
        .into_iter()
        .map(|row| describe(row.job, row.overdue_count));
    let remote = remote?
        .into_iter()
        .map(|job| describe(job.job, job.overdue_count));
    let events = describe("auth-event-consumer".to_owned(), event_backlog);
    let mut jobs: Vec<_> = local.chain(remote).chain([events]).collect();
    jobs.sort_by(|a, b| {
        (b.overdue_count > 0)
            .cmp(&(a.overdue_count > 0))
            .then_with(|| a.label.cmp(&b.label))
    });
    Ok(jobs)
}

/// A job without a text still shows, under its scheduled name.
fn describe(job: String, overdue_count: i64) -> BackgroundJobDto {
    let text = TEXTS.iter().find(|(name, ..)| *name == job);
    BackgroundJobDto {
        label: text.map_or_else(|| job.clone(), |(_, label, _)| (*label).to_owned()),
        rule: text.map(|(.., rule)| (*rule).to_owned()),
        job,
        overdue_count,
    }
}
