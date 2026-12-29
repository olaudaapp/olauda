//! The courses members took before, so a past week keeps showing them the
//! lessons they had once they take others.

use crate::error::AppResult;
use sqlx::PgConnection;
use uuid::Uuid;

/// To be called right before these members' courses change: the days until
/// yesterday keep the ones they had. A choice that did not last a week was a
/// mistake, so the one that corrects it counts for its days too.
pub async fn keep_past_courses(
    db: &mut PgConnection,
    tenant_id: Uuid,
    members: &[Uuid],
) -> AppResult<()> {
    sqlx::query!(
        r#"INSERT INTO past_course_choices (membership_id, last_day, courses)
           SELECT member.id, (now() AT TIME ZONE g.time_zone)::date - 1,
                  taken_courses(member.user_id, g.id)
           FROM user_roles member
           JOIN groups g ON g.id = member.tenant_id
           WHERE g.id = $1
             AND member.user_id = ANY($2)
             AND member.done_course_setup
             AND (member.courses_chosen_at IS NULL
                  OR member.courses_chosen_at < now() - interval '7 days')
           ON CONFLICT DO NOTHING"#,
        tenant_id,
        members
    )
    .execute(&mut *db)
    .await?;
    sqlx::query!(
        r#"UPDATE user_roles SET courses_chosen_at = now()
           WHERE tenant_id = $1 AND user_id = ANY($2)"#,
        tenant_id,
        members
    )
    .execute(db)
    .await?;
    Ok(())
}
