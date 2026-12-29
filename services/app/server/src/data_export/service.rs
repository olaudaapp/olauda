use super::dto::*;
use crate::{
    common::{
        client::ClientInfo,
        cloudinary::{Cloudinary, ResourceType},
    },
    error::{AppError, AppResult},
    identity::service_api::CredentialsExport,
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use chrono::Utc;
use serde_json::{Map, Value};
use sqlx::PgPool;
use uuid::Uuid;

/// What a report snapshot may reveal. The snapshot also names the content's
/// author and other members' uploads, which belong to someone else. Notes and
/// files use the same fields: a note's text is its description, a file's name
/// its title.
const REPORTED_CONTENT_FIELDS: &[&str] = &[
    "itemId",
    "itemCategory",
    "itemType",
    "itemTitle",
    "itemSubject",
    "itemCourse",
    "itemDescription",
    "itemDueDate",
    "itemTenantId",
];

pub struct DataExportService {
    db: PgPool,
    cloudinary: Cloudinary,
}

impl DataExportService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            cloudinary: state.cloudinary.clone(),
        }
    }

    /// Everything stored about `user_id`, read from one snapshot so the parts
    /// agree with each other.
    /// `credentials` is what the authorization server holds about the user.
    pub async fn collect(
        &self,
        user_id: Uuid,
        credentials: CredentialsExport,
    ) -> AppResult<DataExport> {
        let mut tx = self.db.begin().await?;

        sqlx::query!("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .execute(&mut *tx)
            .await?;

        let profile = sqlx::query!(
            r#"SELECT u.id, u.email, u.name AS "name!", u.preferences,
                      (SELECT r.name FROM user_roles ur
                       JOIN roles r ON r.id = ur.role_id
                       WHERE ur.user_id = u.id AND ur.tenant_id IS NULL
                       ORDER BY r.id LIMIT 1) AS "platform_role?",
                      u.last_active_group_id, u.suggestions_reset_at,
                      (SELECT b.banned_at FROM banned_users b WHERE b.user_id = u.id) AS "banned_at?",
                      u.created_at, u.updated_at
               FROM users u
               WHERE u.id = $1"#,
            user_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("User not found"))?;

        let account = Account {
            id: profile.id,
            email: profile.email,
            has_password: credentials.has_password,
            mfa_enabled: credentials.mfa_enabled,
            mfa_failed_attempts: credentials.mfa_failed_attempts,
            mfa_locked_until: credentials.mfa_locked_until,
            password_failed_attempts: credentials.password_failed_attempts,
            password_locked_until: credentials.password_locked_until,
            reauth_failed_attempts: credentials.reauth_failed_attempts,
            reauth_locked_until: credentials.reauth_locked_until,
            preferences: profile.preferences,
            platform_role: profile.platform_role,
            last_active_group_id: profile.last_active_group_id,
            last_login_at: credentials.last_login_at,
            suggestions_reset_at: profile.suggestions_reset_at,
            banned_at: profile.banned_at,
            created_at: profile.created_at,
            updated_at: profile.updated_at,
        };

        let memberships = sqlx::query_as!(
            Membership,
            r#"SELECT g.id AS group_id, g.name AS group_name, r.name AS role,
                      g.owner_id = ur.user_id AS "is_owner!",
                      ur.done_course_setup, ur.personalized, ur.notifications,
                      ur.assigned_at AS joined_at
               FROM user_roles ur
               JOIN groups g ON g.id = ur.tenant_id
               JOIN roles r ON r.id = ur.role_id
               WHERE ur.user_id = $1
               ORDER BY ur.assigned_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let courses = sqlx::query_as!(
            CourseChoice,
            r#"SELECT s.tenant_id AS group_id, s.name AS subject, c.name AS course,
                      c.course_type, uc.enrolled_at
               FROM user_courses uc
               JOIN subjects s ON s.id = uc.subject_id
               JOIN courses c ON c.id = uc.course_id
               WHERE uc.user_id = $1
               ORDER BY s.tenant_id, s.name"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let past_courses = sqlx::query_as!(
            PastCourseChoice,
            r#"SELECT member.tenant_id AS "group_id!", s.name AS "subject?", c.name AS "course?",
                      choice.last_day AS taken_until
               FROM past_course_choices choice
               JOIN user_roles member ON member.id = choice.membership_id
               CROSS JOIN LATERAL jsonb_each_text(choice.courses) AS taken(subject_id, course_id)
               LEFT JOIN subjects s ON s.id = taken.subject_id::uuid
               LEFT JOIN courses c ON c.id = taken.course_id::uuid
               WHERE member.user_id = $1
               ORDER BY member.tenant_id, choice.last_day, s.name"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let bans = sqlx::query_as!(
            GroupBan,
            r#"SELECT b.tenant_id AS group_id, g.name AS group_name, b.banned_at
               FROM group_bans b
               JOIN groups g ON g.id = b.tenant_id
               WHERE b.user_id = $1
               ORDER BY b.banned_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let mutes = sqlx::query_as!(
            GroupMute,
            r#"SELECT m.tenant_id AS group_id, g.name AS group_name, m.muted_at
               FROM group_mutes m
               JOIN groups g ON g.id = m.tenant_id
               WHERE m.user_id = $1
               ORDER BY m.muted_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let invites = sqlx::query_as!(
            GroupInvite,
            r#"SELECT i.tenant_id AS group_id, g.name AS group_name,
                      i.created_by IS NOT DISTINCT FROM $1 AS "created_by_you!",
                      i.used_by IS NOT DISTINCT FROM $1 AS "used_by_you!",
                      i.revoked_by IS NOT DISTINCT FROM $1 AS "revoked_by_you!",
                      i.max_uses, i.use_count, i.created_at, i.expires_at, i.used_at,
                      i.revoked_at
               FROM group_invites i
               JOIN groups g ON g.id = i.tenant_id
               WHERE $1 IN (i.created_by, i.used_by, i.revoked_by)
               ORDER BY i.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let shared_links = sqlx::query_as!(
            SharedLink,
            r#"SELECT l.tenant_id AS group_id, g.name AS group_name, l.item_id AS task_id,
                      l.note_id, l.created_at, l.expires_at
               FROM share_links l
               JOIN groups g ON g.id = l.tenant_id
               WHERE l.created_by = $1
               ORDER BY l.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let join_requests = sqlx::query_as!(
            JoinRequest,
            r#"SELECT r.tenant_id AS group_id, g.name AS group_name,
                      r.invite_id IS NOT NULL AS "allowed!", r.created_at, r.expires_at
               FROM join_requests r
               JOIN groups g ON g.id = r.tenant_id
               WHERE r.user_id = $1
               ORDER BY r.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let calendar_subscriptions = sqlx::query_as!(
            CalendarSubscription,
            r#"SELECT f.tenant_id AS group_id, g.name AS group_name, f.created_at
               FROM calendar_feeds f
               JOIN groups g ON g.id = f.tenant_id
               WHERE f.user_id = $1
               ORDER BY f.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let tasks = sqlx::query_as!(
            Task,
            r#"SELECT i.id, i.tenant_id AS group_id, g.name AS group_name, i.category,
                      i.type, i.title, COALESCE(s.name, i.custom_subject) AS "subject!",
                      c.name AS "course?", i.description, i.editor_note,
                      i.due_date, i.created_at, i.updated_at
               FROM items i
               JOIN groups g ON g.id = i.tenant_id
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               WHERE i.created_by = $1
               ORDER BY i.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let notes = sqlx::query_as!(
            Note,
            r#"SELECT n.id, n.tenant_id AS group_id, g.name AS group_name, n.title,
                      COALESCE(s.name, n.custom_subject) AS "subject!", c.name AS "course?",
                      n.topic, n.content, n.lesson_date, n.created_at, n.updated_at
               FROM notes n
               JOIN groups g ON g.id = n.tenant_id
               LEFT JOIN subjects s ON s.id = n.subject_id
               LEFT JOIN courses c ON c.id = n.course_id
               WHERE n.created_by = $1
               ORDER BY n.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        // Thumbnails are derived from the user's documents, not uploaded by them.
        let files = sqlx::query!(
            r#"SELECT a.public_id, a.resource_type AS "resource_type: ResourceType",
                      a.format, a.purpose, a.original_name, a.uploaded_at,
                      at.item_id AS "item_id?", nat.note_id AS "note_id?"
               FROM assets a
               LEFT JOIN item_attachments at ON at.asset_id = a.id
               LEFT JOIN note_attachments nat ON nat.asset_id = a.id
               WHERE a.uploaded_by = $1 AND a.purpose <> 'thumbnail'
               ORDER BY a.uploaded_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?
        .into_iter()
        .map(|f| UploadedFile {
            url: self
                .cloudinary
                .original_url(&f.public_id, f.resource_type, &f.format),
            name: f.original_name,
            format: f.format,
            resource_type: f.resource_type,
            purpose: f.purpose,
            task_id: f.item_id,
            note_id: f.note_id,
            uploaded_at: f.uploaded_at,
        })
        .collect();

        let announcements = sqlx::query_as!(
            Announcement,
            r#"SELECT a.id, a.tenant_id AS group_id, g.name AS group_name,
                      a.content, a.important, a.created_at, a.updated_at
               FROM announcements a
               JOIN groups g ON g.id = a.tenant_id
               WHERE a.created_by = $1
               ORDER BY a.created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let system_announcements = sqlx::query_as!(
            SystemAnnouncement,
            r#"SELECT id, content, important, starts_at, ends_at, created_at
               FROM system_announcements
               WHERE created_by = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let task_states = sqlx::query_as!(
            TaskState,
            r#"SELECT x.task_id AS "task_id!", x.state AS "state!", x.at AS "at!"
               FROM (
                   SELECT item_id AS task_id, 'checked' AS state, checked_at AS at
                   FROM keep_checked WHERE user_id = $1
                   UNION ALL
                   SELECT item_id, 'pinned', pinned_at
                   FROM pinned_items WHERE user_id = $1
                   UNION ALL
                   SELECT item_id, status, archived_at
                   FROM user_item_visibility WHERE user_id = $1 AND status IS NOT NULL
               ) x
               ORDER BY x.at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let edited_tasks = sqlx::query_as!(
            TaskEdit,
            r#"SELECT item_id AS task_id, edited_at
               FROM item_editors
               WHERE user_id = $1
               ORDER BY edited_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let read_announcements = sqlx::query_as!(
            AnnouncementRead,
            r#"SELECT announcement_id, read_at
               FROM user_announcement_read_status
               WHERE user_id = $1
               ORDER BY read_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let read_system_announcements = sqlx::query_as!(
            AnnouncementRead,
            r#"SELECT announcement_id, read_at
               FROM system_announcement_reads
               WHERE user_id = $1
               ORDER BY read_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let homework_answers = sqlx::query_as!(
            HomeworkAnswerEntry,
            r#"SELECT hl.tenant_id AS group_id, hl.lesson_date, s.name AS subject,
                      c.name AS "course?", a.answer, a.answered_at
               FROM homework_answers a
               JOIN homework_lessons hl ON hl.id = a.homework_lesson_id
               JOIN subjects s ON s.id = hl.subject_id
               LEFT JOIN courses c ON c.id = hl.course_id
               WHERE a.user_id = $1
               ORDER BY a.answered_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let recap_days = sqlx::query_as!(
            RecapDay,
            r#"SELECT tenant_id AS group_id, day FROM recap_days
               WHERE user_id = $1
               ORDER BY day"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let filed_reports = sqlx::query!(
            r#"SELECT report_type, category, reason, reporter_email, reported_at, status,
                      decided_at, details
               FROM reports
               WHERE reporter_id = $1
               ORDER BY reported_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?
        .into_iter()
        .map(|r| FiledReport {
            reported_content: reported_content(&r.report_type, r.details),
            kind: r.report_type,
            category: r.category,
            reason: r.reason,
            reporter_email: r.reporter_email,
            reported_at: r.reported_at,
            status: r.status,
            decided_at: r.decided_at,
        })
        .collect();

        // Snapshots name the content's author by email only. Containment, so
        // the GIN index on `details` finds them.
        let reports_about_you = sqlx::query!(
            r#"SELECT report_type, automatic, screening_score, reported_at, status, decided_at,
                      details
               FROM reports
               WHERE details @> jsonb_build_object('creatorEmail', $1::text)
               ORDER BY reported_at"#,
            account.email
        )
        .fetch_all(&mut *tx)
        .await?
        .into_iter()
        .map(|r| ReportAboutYou {
            reported_content: reported_content(&r.report_type, r.details),
            kind: r.report_type,
            automatic: r.automatic,
            screening_score: r.screening_score,
            reported_at: r.reported_at,
            status: r.status,
            decided_at: r.decided_at,
        })
        .collect();

        let push_devices = sqlx::query_as!(
            PushDevice,
            r#"SELECT session_id, renewed_at
               FROM push_devices
               WHERE user_id = $1
               ORDER BY renewed_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let widgets = sqlx::query_as!(
            WidgetAccess,
            r#"SELECT session_id, renewed_at
               FROM widget_tokens
               WHERE user_id = $1
               ORDER BY renewed_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        // Where someone else acted on the account, such as an admin, the
        // address and browser are theirs and stay out.
        let security_events = sqlx::query_as!(
            SecurityEventEntry,
            r#"SELECT event_type, outcome,
                      CASE WHEN actor_id IS NULL OR actor_id = $1
                           THEN host(ip_address) END AS "ip_address?",
                      CASE WHEN actor_id IS NULL OR actor_id = $1
                           THEN user_agent END AS "user_agent?",
                      tenant_id AS group_id, metadata, created_at
               FROM security_events
               WHERE user_id = $1 OR actor_id = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        let activity_log = sqlx::query_as!(
            ActivityEntry,
            r#"SELECT type AS kind, meta, created_at
               FROM user_activity
               WHERE user_id = $1
               ORDER BY created_at"#,
            user_id
        )
        .fetch_all(&mut *tx)
        .await?;

        tx.commit().await?;

        Ok(DataExport {
            format: FORMAT,
            version: FORMAT_VERSION,
            exported_at: Utc::now(),
            account: AccountExport {
                display_name: profile.name,
                account,
            },
            linked_accounts: credentials.linked_accounts,
            groups: GroupsExport {
                memberships,
                courses,
                past_courses,
                bans,
                mutes,
                invites,
                shared_links,
                join_requests,
                calendar_subscriptions,
            },
            content: ContentExport {
                tasks,
                notes,
                files,
                announcements,
                system_announcements,
            },
            interactions: InteractionsExport {
                task_states,
                edited_tasks,
                read_announcements,
                read_system_announcements,
                homework_answers,
                recap_days,
            },
            reports: ReportsExport {
                filed: filed_reports,
                about_your_content: reports_about_you,
            },
            security: SecurityExport {
                passkeys: credentials.passkeys,
                recovery_codes: credentials.recovery_codes,
                sessions: credentials.sessions,
                connected_assistants: credentials.connected_agents,
                push_devices,
                widgets,
                // Sign-in's events first, then those of the API, each in order.
                events: credentials
                    .events
                    .into_iter()
                    .chain(security_events)
                    .collect(),
                password_resets: credentials.password_resets,
                email_verifications: credentials.email_verifications,
                email_changes: credentials.email_changes,
            },
            activity_log,
        })
    }

    /// Recorded so the operator can show when access was granted (Art. 5(2)
    /// GDPR), and because a copy of everything is what a stolen account is
    /// most worth.
    pub async fn log_export(&self, user_id: Uuid, client: &ClientInfo) -> AppResult<()> {
        SecurityEvent::new(SecurityEventKind::DataExported)
            .user(user_id)
            .actor(user_id)
            .client(client)
            .record(&self.db)
            .await?;

        Ok(())
    }
}

fn reported_content(report_type: &str, details: Value) -> Value {
    let allowed = match report_type {
        "task" | "note" | "media" => REPORTED_CONTENT_FIELDS,
        _ => &[],
    };

    let Value::Object(mut snapshot) = details else {
        return Value::Object(Map::new());
    };

    snapshot.retain(|key, _| allowed.contains(&key.as_str()));
    Value::Object(snapshot)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn task_snapshots_drop_the_author_and_attachments() {
        let details = json!({
            "itemId": "i",
            "itemTitle": "Mathe",
            "itemEditorNote": "note by a moderator",
            "itemAttachments": [{ "createdBy": "someone" }],
            "creatorEmail": "author@example.com",
        });

        assert_eq!(
            reported_content("task", details),
            json!({ "itemId": "i", "itemTitle": "Mathe" })
        );
    }

    #[test]
    fn note_and_file_snapshots_keep_their_content() {
        let note = json!({ "itemTitle": "Photosynthesis", "itemDescription": "Light reaction" });
        assert_eq!(reported_content("note", note.clone()), note);

        let file = json!({ "itemTitle": "board.jpg", "creatorEmail": "author@example.com" });
        assert_eq!(
            reported_content("media", file),
            json!({ "itemTitle": "board.jpg" })
        );
    }

    #[test]
    fn unknown_report_types_reveal_nothing() {
        assert_eq!(
            reported_content("other", json!({ "itemId": "i" })),
            json!({})
        );
        assert_eq!(reported_content("task", json!("legacy")), json!({}));
    }
}
