use super::{
    content,
    dto::{
        AuthorStanding, ReportAction, ReportCategory, ReportDto, ReportPageDto, ReportSource,
        ReportStatus, ReportType, ReportedTaskDto,
    },
};
use crate::{
    activity_log::record_activity,
    assets::{dto::FileDto, stored_file},
    common::{
        client::ClientInfo, cloudinary::Cloudinary, role::Role, text::DisplayText, wakeup::Wakeup,
    },
    error::{AppError, AppResult},
    identity::{bans, client::AuthServerClient, extractors::AuthUser},
    items::category::{ItemCategory, ItemType},
    realtime::event::{AdminTopic, Notice, publish},
    security_log::{SecurityEvent, SecurityEventKind},
    state::AppState,
};
use serde_json::{Value, json};
use sqlx::{PgConnection, PgPool, types::Json};
use std::collections::HashMap;
use uuid::Uuid;

pub const REASON_MAX_CHARS: usize = 5000;

/// The most reports one list shows; superadmins decide the oldest first, so
/// the rest come into view as those are decided.
const PAGE_SIZE: i64 = 100;

/// Who files a report: an account, or someone without one who opened a link
/// that was shared outside its group.
#[derive(Debug, Clone, Copy)]
pub enum Reporter<'a> {
    Account {
        id: Uuid,
        email: &'a str,
    },
    Visitor {
        /// Where they can be reached, if they said so.
        email: Option<&'a str>,
    },
}

impl<'a> Reporter<'a> {
    fn id(self) -> Option<Uuid> {
        match self {
            Self::Account { id, .. } => Some(id),
            Self::Visitor { .. } => None,
        }
    }

    fn email(self) -> Option<&'a str> {
        match self {
            Self::Account { email, .. } => Some(email),
            Self::Visitor { email } => email,
        }
    }
}

impl<'a> From<&'a AuthUser> for Reporter<'a> {
    fn from(user: &'a AuthUser) -> Self {
        Self::Account {
            id: user.user_id,
            email: &user.email,
        }
    }
}

/// Where a reported file is attached.
#[derive(Debug, Clone, Copy)]
pub enum AttachedTo {
    Task(Uuid),
    Note(Uuid),
}

/// A file someone reported, and what it is attached to.
struct ReportedFile {
    asset_id: Uuid,
    title: String,
    subject_name: String,
    course_name: Option<String>,
    uploader_id: Option<Uuid>,
    uploader_email: Option<String>,
}

/// An upload that the screening leaves to a superadmin.
#[derive(Debug, Clone, Copy)]
pub struct AutomaticReport<'a> {
    pub asset_id: Uuid,
    /// The group it was uploaded for; a picture belongs to none.
    pub tenant_id: Option<Uuid>,
    /// `None` once they deleted their account.
    pub uploader: Option<Uuid>,
    pub file_name: Option<&'a str>,
    /// How likely it breaks the content policy; `None` if it could not be
    /// screened.
    pub score: Option<f64>,
}

/// The files a report keeps until it is decided, even if they are removed or
/// what they belong to is deleted first.
#[derive(Debug, Clone, Copy)]
enum KeptFiles {
    OfTask(Uuid),
    OfNote(Uuid),
    Single(Uuid),
}

/// A new report and the content it is about.
struct NewReport<'a> {
    report_type: ReportType,
    automatic: bool,
    category: Option<ReportCategory>,
    reason: Option<&'a str>,
    reporter_id: Option<Uuid>,
    reporter_email: Option<&'a str>,
    author_id: Option<Uuid>,
    screening_score: Option<f32>,
    details: ReportedTaskDto,
}

impl<'a> NewReport<'a> {
    /// One that a person filed, with a snapshot of what it is about, so it still
    /// shows that once the content itself is gone.
    fn filed_by(
        reporter: Reporter<'a>,
        report_type: ReportType,
        category: Option<ReportCategory>,
        reason: Option<&'a DisplayText>,
        author_id: Option<Uuid>,
        details: ReportedTaskDto,
    ) -> Self {
        Self {
            report_type,
            automatic: false,
            category,
            reason: reason.map(DisplayText::as_str),
            reporter_id: reporter.id(),
            reporter_email: reporter.email(),
            author_id,
            screening_score: None,
            details,
        }
    }
}

/// The open reports about one piece of content, which a decision settles
/// together.
struct ReportedContent {
    report_type: ReportType,
    content_id: Uuid,
    author_id: Option<Uuid>,
    status: ReportStatus,
}

pub struct ReportsService {
    db: PgPool,
    cloudinary: Cloudinary,
    auth_server: AuthServerClient,
    asset_sweep: Wakeup,
}

impl ReportsService {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            auth_server: s.auth_server.clone(),
            asset_sweep: s.asset_sweep.clone(),
        }
    }

    pub async fn report_task(
        &self,
        tenant_id: Uuid,
        reporter: Reporter<'_>,
        item_id: Uuid,
        category: Option<ReportCategory>,
        reason: Option<&DisplayText>,
    ) -> AppResult<()> {
        let item = sqlx::query!(
            r#"SELECT i.id, i.category AS "category: ItemCategory", i.type AS "type: ItemType", i.title,
                      COALESCE(s.name, i.custom_subject) AS "subject_name!", c.name AS "course_name?",
                      COALESCE(i.description, '') AS "description!", i.due_date,
                      COALESCE(i.editor_note, '') AS "editor_note!", i.tenant_id,
                      i.created_by AS "creator_id?", u.email AS "creator_email?: String"
               FROM items i
               LEFT JOIN subjects s ON s.id = i.subject_id
               LEFT JOIN courses c ON c.id = i.course_id
               LEFT JOIN users u ON u.id = i.created_by
               WHERE i.id = $1 AND i.tenant_id = $2 AND i.visible_to IS NULL"#,
            item_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

        let details = ReportedTaskDto {
            item_id: item.id,
            item_title: item.title,
            item_category: Some(item.category),
            item_type: item.r#type,
            item_subject: item.subject_name,
            item_course: item.course_name,
            item_description: item.description,
            item_due_date: Some(item.due_date),
            item_editor_note: item.editor_note,
            item_tenant_id: Some(item.tenant_id),
            creator_email: item.creator_email,
        };
        let report = NewReport::filed_by(
            reporter,
            ReportType::Task,
            category,
            reason,
            item.creator_id,
            details,
        );
        self.file(
            reporter,
            report,
            KeptFiles::OfTask(item.id),
            "item:report",
            json!({ "itemId": item.id }),
        )
        .await
    }

    /// A note's snapshot uses the task's fields: its text stands in the
    /// description, and it has neither type nor date.
    pub async fn report_note(
        &self,
        tenant_id: Uuid,
        reporter: Reporter<'_>,
        note_id: Uuid,
        category: Option<ReportCategory>,
        reason: Option<&DisplayText>,
    ) -> AppResult<()> {
        let note = sqlx::query!(
            r#"SELECT n.id, n.title, COALESCE(s.name, n.custom_subject) AS "subject_name!",
                      c.name AS "course_name?", n.content, n.tenant_id,
                      n.created_by AS "creator_id?", u.email AS "creator_email?: String"
               FROM notes n
               LEFT JOIN subjects s ON s.id = n.subject_id
               LEFT JOIN courses c ON c.id = n.course_id
               LEFT JOIN users u ON u.id = n.created_by
               WHERE n.id = $1 AND n.tenant_id = $2"#,
            note_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Note not found."))?;

        let details = ReportedTaskDto {
            item_id: note.id,
            item_title: note.title,
            item_category: None,
            item_type: None,
            item_subject: note.subject_name,
            item_course: note.course_name,
            item_description: note.content,
            item_due_date: None,
            item_editor_note: String::new(),
            item_tenant_id: Some(note.tenant_id),
            creator_email: note.creator_email,
        };
        let report = NewReport::filed_by(
            reporter,
            ReportType::Note,
            category,
            reason,
            note.creator_id,
            details,
        );
        self.file(
            reporter,
            report,
            KeptFiles::OfNote(note.id),
            "note:report",
            json!({ "noteId": note.id }),
        )
        .await
    }

    /// Reports one file of a task or note, so that deciding on it leaves the
    /// rest alone. Its author is whoever uploaded it, not whoever wrote the
    /// task or note.
    pub async fn report_file(
        &self,
        tenant_id: Uuid,
        reporter: Reporter<'_>,
        attached_to: AttachedTo,
        attachment_id: Uuid,
        category: Option<ReportCategory>,
        reason: Option<&DisplayText>,
    ) -> AppResult<()> {
        let file = match attached_to {
            AttachedTo::Task(item_id) => {
                sqlx::query_as!(
                    ReportedFile,
                    r#"SELECT at.asset_id, i.title,
                              COALESCE(s.name, i.custom_subject) AS "subject_name!",
                              c.name AS "course_name?",
                              at.created_by AS uploader_id, u.email AS "uploader_email?: String"
                       FROM item_attachments at
                       JOIN items i ON i.id = at.item_id
                       LEFT JOIN subjects s ON s.id = i.subject_id
                       LEFT JOIN courses c ON c.id = i.course_id
                       LEFT JOIN users u ON u.id = at.created_by
                       WHERE at.id = $1 AND i.id = $2 AND i.tenant_id = $3
                         AND i.visible_to IS NULL"#,
                    attachment_id,
                    item_id,
                    tenant_id
                )
                .fetch_optional(&self.db)
                .await?
            }
            AttachedTo::Note(note_id) => {
                sqlx::query_as!(
                    ReportedFile,
                    r#"SELECT at.asset_id, n.title,
                              COALESCE(s.name, n.custom_subject) AS "subject_name!",
                              c.name AS "course_name?",
                              at.created_by AS uploader_id, u.email AS "uploader_email?: String"
                       FROM note_attachments at
                       JOIN notes n ON n.id = at.note_id
                       LEFT JOIN subjects s ON s.id = n.subject_id
                       LEFT JOIN courses c ON c.id = n.course_id
                       LEFT JOIN users u ON u.id = at.created_by
                       WHERE at.id = $1 AND n.id = $2 AND n.tenant_id = $3"#,
                    attachment_id,
                    note_id,
                    tenant_id
                )
                .fetch_optional(&self.db)
                .await?
            }
        }
        .ok_or_else(|| AppError::not_found("Attachment not found."))?;

        let details = ReportedTaskDto {
            item_id: file.asset_id,
            item_title: file.title,
            item_category: None,
            item_type: None,
            item_subject: file.subject_name,
            item_course: file.course_name,
            item_description: String::new(),
            item_due_date: None,
            item_editor_note: String::new(),
            item_tenant_id: Some(tenant_id),
            creator_email: file.uploader_email,
        };
        let report = NewReport::filed_by(
            reporter,
            ReportType::Media,
            category,
            reason,
            file.uploader_id,
            details,
        );
        let (activity, logged) = match attached_to {
            AttachedTo::Task(item_id) => (
                "item:attachment:report",
                json!({ "itemId": item_id, "attachmentId": attachment_id }),
            ),
            AttachedTo::Note(note_id) => (
                "note:attachment:report",
                json!({ "noteId": note_id, "attachmentId": attachment_id }),
            ),
        };
        self.file(
            reporter,
            report,
            KeptFiles::Single(file.asset_id),
            activity,
            logged,
        )
        .await
    }

    /// Files what a person reported. Someone with an open report about the same
    /// content files nothing new.
    async fn file(
        &self,
        reporter: Reporter<'_>,
        report: NewReport<'_>,
        kept_files: KeptFiles,
        activity: &str,
        logged: Value,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let content_id = report.details.item_id;
        if Self::already_reported(&mut tx, report.report_type, content_id, reporter).await? {
            return Ok(());
        }
        let report_id = Self::insert(&mut tx, report).await?;
        Self::keep_files(&mut tx, report_id, kept_files).await?;

        if let Some(reporter_id) = reporter.id() {
            record_activity(&mut *tx, reporter_id, activity, logged).await?;
        }

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Files an automatic moderation report for an upload of its own.
    pub async fn report_automatic_media(&self, report: AutomaticReport<'_>) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let notice = Self::file_automatic(&mut tx, report).await?;
        publish(&mut *tx, [notice]).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Files an automatic moderation report and keeps its file, so superadmins
    /// can review it even if it is never attached or is deleted first. Returns
    /// what to announce.
    pub async fn file_automatic(
        conn: &mut PgConnection,
        report: AutomaticReport<'_>,
    ) -> AppResult<Notice> {
        let creator_email =
            sqlx::query_scalar!(r#"SELECT email FROM users WHERE id = $1"#, report.uploader)
                .fetch_optional(&mut *conn)
                .await?;

        let report_id = Self::insert(
            conn,
            NewReport {
                report_type: ReportType::Media,
                automatic: true,
                category: None,
                reason: None,
                reporter_id: None,
                reporter_email: None,
                author_id: report.uploader,
                #[expect(
                    clippy::cast_possible_truncation,
                    reason = "a probability needs no more than single precision"
                )]
                screening_score: report.score.map(|score| score.clamp(0.0, 1.0) as f32),
                details: ReportedTaskDto {
                    item_id: report.asset_id,
                    item_title: report.file_name.unwrap_or_default().to_owned(),
                    item_category: None,
                    item_type: None,
                    item_subject: String::new(),
                    item_course: None,
                    item_description: String::new(),
                    item_due_date: None,
                    item_editor_note: String::new(),
                    item_tenant_id: report.tenant_id,
                    creator_email,
                },
            },
        )
        .await?;
        Self::keep_files(conn, report_id, KeptFiles::Single(report.asset_id)).await?;

        Ok(Notice::admin(AdminTopic::Reports))
    }

    /// Open reports oldest first, so the longest waiting is decided first;
    /// decided ones latest decision first.
    pub async fn list(
        &self,
        status: ReportStatus,
        source: Option<ReportSource>,
    ) -> AppResult<ReportPageDto> {
        let mut conn = self.db.acquire().await?;
        let rows = sqlx::query!(
            r#"SELECT r.id, r.report_type AS "report_type: ReportType", r.automatic,
                      r.screening_score, r.category AS "category: ReportCategory", r.reason,
                      r.reporter_id AS "reported_by",
                      r.reporter_email, r.reported_at, r.status AS "status: ReportStatus",
                      r.decided_at, d.email AS "decided_by_email?", r.author_id,
                      a.id IS NOT NULL AS "author_known!",
                      EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = r.author_id)
                          AS "author_banned!",
                      EXISTS (SELECT 1 FROM user_roles ur
                              WHERE ur.user_id = r.author_id AND ur.tenant_id IS NULL
                                AND ur.role_id = $3) AS "author_superadmin!",
                      g.name AS "group_name?",
                      (SELECT count(DISTINCT (o.report_type, o.details->>'itemId'))
                       FROM reports o
                       WHERE o.author_id = r.author_id AND o.status = 'upheld'
                         AND (o.report_type, o.details->>'itemId')
                             IS DISTINCT FROM (r.report_type, r.details->>'itemId')
                      ) AS "author_upheld_count!",
                      (SELECT count(*) FROM reports o
                       WHERE o.reporter_id = r.reporter_id AND o.status = 'dismissed'
                         AND o.id <> r.id
                      ) AS "reporter_dismissed_count!",
                      r.details AS "task: Json<ReportedTaskDto>",
                      CASE r.report_type
                          WHEN 'note' THEN NOT EXISTS (
                              SELECT 1 FROM notes WHERE id = (r.details->>'itemId')::uuid
                          )
                          -- A removed file waits for the sweep, unused and
                          -- claimed so nothing can attach it again.
                          WHEN 'media' THEN NOT EXISTS (
                              SELECT 1 FROM assets f
                              WHERE f.id = (r.details->>'itemId')::uuid
                                AND (f.claimed_at IS NULL
                                     OR EXISTS (SELECT 1 FROM item_attachments WHERE asset_id = f.id)
                                     OR EXISTS (SELECT 1 FROM note_attachments WHERE asset_id = f.id)
                                     OR EXISTS (SELECT 1 FROM groups WHERE avatar_id = f.id)
                                     OR EXISTS (SELECT 1 FROM users WHERE avatar_id = f.id))
                          )
                          ELSE NOT EXISTS (
                              SELECT 1 FROM items WHERE id = (r.details->>'itemId')::uuid
                          )
                      END AS "content_deleted!",
                      count(*) OVER () AS "total!"
               FROM reports r
               LEFT JOIN users d ON d.id = r.decided_by
               LEFT JOIN users a ON a.id = r.author_id
               LEFT JOIN groups g ON g.id = (r.details->>'itemTenantId')::uuid
               WHERE r.status = $1 AND ($2::boolean IS NULL OR r.automatic = $2)
               ORDER BY (CASE WHEN r.status = 'open' THEN r.reported_at END) ASC,
                        r.decided_at DESC, r.id
               LIMIT $4"#,
            status as ReportStatus,
            source.map(|source| source == ReportSource::Automatic),
            Role::Superadmin.db_id_i32(),
            PAGE_SIZE
        )
        .fetch_all(&mut *conn)
        .await?;

        let report_ids: Vec<Uuid> = rows.iter().map(|r| r.id).collect();
        let pinned = sqlx::query!(
            r#"SELECT report_id, asset_id FROM report_attachments
               WHERE report_id = ANY($1)
               ORDER BY report_id, position"#,
            &report_ids
        )
        .fetch_all(&mut *conn)
        .await?;
        let asset_ids: Vec<Uuid> = pinned.iter().map(|p| p.asset_id).collect();
        let files = stored_file::load(&mut *conn, &asset_ids).await?;

        let mut attachments: HashMap<Uuid, Vec<FileDto>> = HashMap::new();
        for pin in pinned {
            if let Some(file) = files.get(&pin.asset_id) {
                attachments
                    .entry(pin.report_id)
                    .or_default()
                    .push(file.to_dto(&self.cloudinary));
            }
        }

        let total = rows.first().map_or(0, |r| r.total);
        let items = rows
            .into_iter()
            .map(|r| ReportDto {
                item_attachments: attachments.remove(&r.id).unwrap_or_default(),
                id: r.id,
                report_type: r.report_type,
                automatic: r.automatic,
                screening_score: r.screening_score,
                category: r.category,
                reason: r.reason,
                reported_by: r.reported_by,
                reporter_email: r.reporter_email,
                reported_at: r.reported_at,
                status: r.status,
                decided_at: r.decided_at,
                decided_by_email: r.decided_by_email,
                author_id: r.author_id,
                author_standing: AuthorStanding::of(
                    r.author_known,
                    r.author_banned,
                    r.author_superadmin,
                ),
                group_name: r.group_name,
                author_upheld_count: r.author_upheld_count,
                reporter_dismissed_count: r.reporter_dismissed_count,
                task: r.task.0,
                content_deleted: r.content_deleted,
            })
            .collect();

        Ok(ReportPageDto { items, total })
    }

    /// Carries out a superadmin's decision on a report. It settles every open
    /// report about the same content, since they all ask the same question.
    pub async fn decide(
        &self,
        report_id: Uuid,
        action: ReportAction,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        match action {
            ReportAction::Dismiss => self.dismiss(report_id, admin_id, client).await,
            ReportAction::DeleteContent => self.delete_content(report_id, admin_id, client).await,
            ReportAction::BanAuthor => {
                let reported = Self::load(&mut *self.db.acquire().await?, report_id).await?;
                Self::ensure_not_dismissed(&reported)?;
                let author = reported
                    .author_id
                    .ok_or_else(|| AppError::bad_request("The author is unknown."))?;
                // The ban ends the author's sessions at the authorization
                // server, so it is committed on its own; a report left open
                // by a failure after it is decided on the next attempt.
                bans::ban_user(&self.db, &self.auth_server, author, admin_id, client).await?;
                self.delete_content(report_id, admin_id, client).await
            }
        }
    }

    async fn dismiss(&self, report_id: Uuid, admin_id: Uuid, client: &ClientInfo) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let reported = Self::load(&mut tx, report_id).await?;
        match reported.status {
            ReportStatus::Dismissed => return Ok(()),
            ReportStatus::Upheld => {
                return Err(AppError::bad_request("The report is already upheld."));
            }
            ReportStatus::Open => {}
        }

        let decided = Self::settle(&mut tx, &reported, ReportStatus::Dismissed, admin_id).await?;

        SecurityEvent::new(SecurityEventKind::AdminReportDismissed)
            .actor(admin_id)
            .client(client)
            .metadata(json!({
                "reportIds": decided,
                "type": reported.report_type,
                "contentId": reported.content_id,
            }))
            .record(&mut *tx)
            .await?;

        publish(&mut *tx, [Notice::admin(AdminTopic::Reports)]).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    async fn delete_content(
        &self,
        report_id: Uuid,
        admin_id: Uuid,
        client: &ClientInfo,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;
        let reported = Self::load(&mut tx, report_id).await?;
        Self::ensure_not_dismissed(&reported)?;

        let deleted = content::delete(&mut tx, reported.report_type, reported.content_id).await?;
        let decided = Self::settle(&mut tx, &reported, ReportStatus::Upheld, admin_id).await?;

        // Content that was already gone only has its reports upheld, which
        // is logged too while there were open ones.
        let (event, mut notices) = match deleted {
            Some(notices) => (Some(SecurityEventKind::AdminContentDeleted), notices),
            None => (
                (!decided.is_empty()).then_some(SecurityEventKind::AdminReportUpheld),
                Vec::new(),
            ),
        };
        if let Some(event) = event {
            SecurityEvent::new(event)
                .user_if_known(reported.author_id)
                .actor(admin_id)
                .client(client)
                .metadata(json!({
                    "reportIds": decided,
                    "type": reported.report_type,
                    "contentId": reported.content_id,
                }))
                .record(&mut *tx)
                .await?;
        }
        notices.push(Notice::admin(AdminTopic::Reports));
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        self.asset_sweep.wake();

        Ok(())
    }

    /// Locks the report, so two superadmins deciding at once take turns.
    async fn load(conn: &mut PgConnection, report_id: Uuid) -> AppResult<ReportedContent> {
        let row = sqlx::query!(
            r#"SELECT report_type AS "report_type: ReportType",
                      (details->>'itemId')::uuid AS "content_id!",
                      author_id, status AS "status: ReportStatus"
               FROM reports WHERE id = $1
               FOR UPDATE"#,
            report_id
        )
        .fetch_optional(conn)
        .await?
        .ok_or_else(|| AppError::not_found("Report not found."))?;

        Ok(ReportedContent {
            report_type: row.report_type,
            content_id: row.content_id,
            author_id: row.author_id,
            status: row.status,
        })
    }

    fn ensure_not_dismissed(reported: &ReportedContent) -> AppResult<()> {
        if reported.status == ReportStatus::Dismissed {
            return Err(AppError::bad_request("The report is already dismissed."));
        }
        Ok(())
    }

    /// Decides every open report about the content and lets go of the files
    /// they kept: a deleted file goes with the sweep, a kept one stays where
    /// it is used. Returns the reports it decided.
    async fn settle(
        conn: &mut PgConnection,
        reported: &ReportedContent,
        status: ReportStatus,
        admin_id: Uuid,
    ) -> AppResult<Vec<Uuid>> {
        let decided = sqlx::query_scalar!(
            r#"WITH decided AS (
                   UPDATE reports
                   SET status = $3, decided_at = now(), decided_by = $4
                   WHERE report_type = $1 AND details->>'itemId' = $2::uuid::text
                     AND status = 'open'
                   RETURNING id
               ),
               released AS (
                   DELETE FROM report_attachments
                   WHERE report_id IN (
                       SELECT id FROM reports
                       WHERE report_type = $1 AND details->>'itemId' = $2::uuid::text
                   )
               )
               SELECT id AS "id!" FROM decided"#,
            reported.report_type as ReportType,
            reported.content_id,
            status as ReportStatus,
            admin_id
        )
        .fetch_all(conn)
        .await?;

        Ok(decided)
    }

    /// Whether the reporter already has an open report about the content, so
    /// reporting it twice files nothing new. Visitors cannot be told apart,
    /// so each of their reports counts.
    async fn already_reported(
        conn: &mut PgConnection,
        report_type: ReportType,
        content_id: Uuid,
        reporter: Reporter<'_>,
    ) -> AppResult<bool> {
        let Some(reporter_id) = reporter.id() else {
            return Ok(false);
        };
        let exists = sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM reports
                   WHERE report_type = $1 AND details->>'itemId' = $2::uuid::text
                     AND reporter_id = $3 AND status = 'open'
               ) AS "exists!""#,
            report_type as ReportType,
            content_id,
            reporter_id
        )
        .fetch_one(conn)
        .await?;

        Ok(exists)
    }

    async fn keep_files(
        conn: &mut PgConnection,
        report_id: Uuid,
        files: KeptFiles,
    ) -> AppResult<()> {
        match files {
            KeptFiles::OfTask(item_id) => {
                sqlx::query!(
                    r#"INSERT INTO report_attachments (report_id, asset_id, position)
                       SELECT $1, asset_id,
                              (row_number() OVER (ORDER BY created_at, id) - 1)::smallint
                       FROM item_attachments WHERE item_id = $2"#,
                    report_id,
                    item_id
                )
                .execute(conn)
                .await?
            }
            KeptFiles::OfNote(note_id) => {
                sqlx::query!(
                    r#"INSERT INTO report_attachments (report_id, asset_id, position)
                       SELECT $1, asset_id,
                              (row_number() OVER (ORDER BY created_at, id) - 1)::smallint
                       FROM note_attachments WHERE note_id = $2"#,
                    report_id,
                    note_id
                )
                .execute(conn)
                .await?
            }
            KeptFiles::Single(asset_id) => {
                sqlx::query!(
                    r#"INSERT INTO report_attachments (report_id, asset_id, position)
                       VALUES ($1, $2, 0)"#,
                    report_id,
                    asset_id
                )
                .execute(conn)
                .await?
            }
        };

        Ok(())
    }

    async fn insert(conn: &mut PgConnection, report: NewReport<'_>) -> AppResult<Uuid> {
        let id = sqlx::query_scalar!(
            r#"INSERT INTO reports
                   (report_type, automatic, category, reason, reporter_id, reporter_email,
                    author_id, screening_score, details)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               RETURNING id"#,
            report.report_type as ReportType,
            report.automatic,
            report.category as Option<ReportCategory>,
            report.reason,
            report.reporter_id,
            report.reporter_email,
            report.author_id,
            report.screening_score,
            Json(report.details) as _
        )
        .fetch_one(conn)
        .await?;

        Ok(id)
    }
}
