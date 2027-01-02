//! Classifies whether an assignment contains all the information needed to
//! generate a complete solution directly (hidden metric, never shown directly
//! to users). Exams are never scanned.

use super::category::{ItemCategory, ItemType};
use crate::{
    common::{
        cloudinary::{Cloudinary, ResourceType},
        gemini::{DecisionQuestion, DecisionResponse, Gemini, InputContent},
    },
    realtime::event::{Notice, publish},
};
use sqlx::{PgConnection, PgPool};
use std::{
    collections::{BTreeMap, HashMap, hash_map::Entry},
    sync::{Arc, Mutex, MutexGuard, PoisonError},
};
use tokio::sync::Semaphore;
use uuid::Uuid;

const Q_SOLVABLE: &str = "solvable";
/// High threshold so the solution button only appears when all required source
/// material is genuinely present.
const SOLVABLE_THRESHOLD: f64 = 0.75;
/// Bounds how much attachment data is downloaded and sent per scan/generation.
const MAX_MEDIA_FILES: usize = 8;
const MAX_TOTAL_MEDIA_BYTES: usize = 12 * 1024 * 1024;
/// A check holds its task's media (up to `MAX_TOTAL_MEDIA_BYTES`, and its
/// encoded copy) until Gemini has answered, so only one runs at a time; this
/// also paces the classifier's free-tier key. Solutions have slots of their
/// own (`solution::media_slot`), so a member never waits behind checks.
static CHECK_SLOTS: Semaphore = Semaphore::const_new(1);

#[derive(Debug, Clone)]
pub struct TaskAttachment {
    pub asset_id: Uuid,
    pub original_name: Option<String>,
    pub resource_type: ResourceType,
    pub format: String,
    pub public_id: String,
    pub rendition_public_id: Option<String>,
}

/// The file Gemini can read for an attachment, always delivered as an image
/// resource: images as they are, PDFs, and office files' PDF renditions.
struct ReadableMedia<'a> {
    public_id: &'a str,
    format: &'a str,
    is_pdf: bool,
}

impl TaskAttachment {
    fn readable_media(&self) -> Option<ReadableMedia<'_>> {
        match self.resource_type {
            ResourceType::Image => Some(ReadableMedia {
                public_id: &self.public_id,
                format: &self.format,
                is_pdf: self.format == "pdf",
            }),
            ResourceType::Raw => {
                self.rendition_public_id
                    .as_deref()
                    .map(|public_id| ReadableMedia {
                        public_id,
                        format: "pdf",
                        is_pdf: true,
                    })
            }
        }
    }
}

#[derive(Debug, Clone)]
pub struct TaskContext {
    /// Whether the group lets Gemini process its content.
    pub ai_processing: bool,
    /// The only member who sees the task, if it is private.
    pub visible_to: Option<Uuid>,
    pub category: ItemCategory,
    pub item_type: Option<ItemType>,
    pub title: String,
    pub subject_name: String,
    pub course_name: Option<String>,
    pub description: String,
    pub editor_note: String,
    pub attachments: Vec<TaskAttachment>,
}

impl TaskContext {
    /// Whether any attachment can be sent to Gemini, i.e. whether loading the
    /// task's media holds anything large.
    pub fn has_readable_media(&self) -> bool {
        self.attachments
            .iter()
            .any(|attachment| attachment.readable_media().is_some())
    }

    /// Whether Gemini reads the same in both: the same text and the same
    /// files. A picture that was only turned is still the same file.
    pub fn reads_like(&self, other: &Self) -> bool {
        let readable_files = |task: &Self| -> Vec<Uuid> {
            task.attachments
                .iter()
                .filter(|attachment| attachment.readable_media().is_some())
                .map(|attachment| attachment.asset_id)
                .collect()
        };
        let files = readable_files(self);
        files == readable_files(other)
            && format_task_text(self, files.len()) == format_task_text(other, files.len())
    }
}

/// Loads the task's text fields and attachment asset metadata for solvability
/// scanning or solution generation.
pub async fn load_task_context(
    conn: &mut PgConnection,
    tenant_id: Uuid,
    item_id: Uuid,
) -> sqlx::Result<Option<TaskContext>> {
    let row = sqlx::query!(
        r#"SELECT g.ai_processing, i.visible_to,
                  i.category AS "category: ItemCategory",
                  i.type AS "item_type: ItemType",
                  i.title,
                  COALESCE(s.name, i.custom_subject) AS "subject_name!",
                  c.name AS "course_name?",
                  COALESCE(i.description, '') AS "description!",
                  COALESCE(i.editor_note, '') AS "editor_note!"
           FROM items i
           JOIN groups g ON g.id = i.tenant_id
           LEFT JOIN subjects s ON s.id = i.subject_id
           LEFT JOIN courses c ON c.id = i.course_id
           WHERE i.id = $1 AND i.tenant_id = $2"#,
        item_id,
        tenant_id
    )
    .fetch_optional(&mut *conn)
    .await?;

    let Some(row) = row else {
        return Ok(None);
    };

    let attachment_rows = sqlx::query!(
        r#"SELECT a.id AS asset_id,
                  a.original_name,
                  a.resource_type AS "resource_type!: ResourceType",
                  a.format AS "format!",
                  a.public_id AS "public_id!",
                  rendition.public_id AS "rendition_public_id?"
           FROM item_attachments ia
           JOIN assets a ON a.id = ia.asset_id
           LEFT JOIN assets rendition ON rendition.id = a.rendition_id
           WHERE ia.item_id = $1
           ORDER BY ia.created_at, ia.id"#,
        item_id
    )
    .fetch_all(conn)
    .await?;

    let attachments = attachment_rows
        .into_iter()
        .map(|a| TaskAttachment {
            asset_id: a.asset_id,
            original_name: a.original_name,
            resource_type: a.resource_type,
            format: a.format,
            public_id: a.public_id,
            rendition_public_id: a.rendition_public_id,
        })
        .collect();

    Ok(Some(TaskContext {
        ai_processing: row.ai_processing,
        visible_to: row.visible_to,
        category: row.category,
        item_type: row.item_type,
        title: row.title,
        subject_name: row.subject_name,
        course_name: row.course_name,
        description: row.description,
        editor_note: row.editor_note,
        attachments,
    }))
}

/// Downloads readable attachments (images, PDFs, and converted office PDF
/// renditions) up to the file and byte limits. Callers hold a media slot.
pub async fn load_media_blocks(
    cloudinary: &Cloudinary,
    attachments: &[TaskAttachment],
) -> Vec<InputContent> {
    let mut blocks = Vec::new();
    let mut total_bytes = 0usize;

    for attachment in attachments {
        if blocks.len() >= MAX_MEDIA_FILES || total_bytes == MAX_TOTAL_MEDIA_BYTES {
            break;
        }

        let Some(media) = attachment.readable_media() else {
            continue;
        };
        let bytes = match cloudinary
            .download(media.public_id, ResourceType::Image, media.format)
            .await
        {
            Ok(bytes) => bytes,
            Err(err) => {
                tracing::warn!(
                    public_id = media.public_id,
                    "Failed to download attachment for Gemini: {err}"
                );
                continue;
            }
        };
        if bytes.is_empty() || total_bytes + bytes.len() > MAX_TOTAL_MEDIA_BYTES {
            continue;
        }
        total_bytes += bytes.len();
        blocks.push(if media.is_pdf {
            InputContent::pdf(&bytes)
        } else {
            InputContent::image(&bytes, mime_for_image_format(&attachment.format))
        });
    }

    blocks
}

fn mime_for_image_format(format: &str) -> &'static str {
    match format {
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => "image/jpeg",
    }
}

/// Formats the task's textual fields for both solvability screening and
/// solution generation.
pub fn format_task_text(ctx: &TaskContext, attached_media_count: usize) -> String {
    use std::fmt::Write;

    let mut out = String::new();
    let _ = writeln!(out, "Subject: {}", ctx.subject_name);
    if let Some(course) = &ctx.course_name {
        let _ = writeln!(out, "Course: {course}");
    }
    if let Some(item_type) = ctx.item_type {
        let _ = writeln!(out, "Type: {}", item_type.as_str());
    }
    let _ = writeln!(out, "Title: {}", ctx.title);
    if !ctx.description.trim().is_empty() {
        let _ = writeln!(out, "Description:\n{}", ctx.description.trim());
    } else {
        let _ = writeln!(out, "Description: (none)");
    }
    if !ctx.editor_note.trim().is_empty() {
        let _ = writeln!(out, "Additional note:\n{}", ctx.editor_note.trim());
    }
    let _ = writeln!(
        out,
        "Attached readable images/PDFs included below: {attached_media_count} (total attachments: {})",
        ctx.attachments.len()
    );
    if !ctx.attachments.is_empty() {
        let names: Vec<&str> = ctx
            .attachments
            .iter()
            .filter_map(|a| a.original_name.as_deref())
            .collect();
        if !names.is_empty() {
            let _ = writeln!(out, "Attachment file names: {}", names.join(", "));
        }
    }

    out
}

/// Runs the solvability check in the background after an assignment is
/// created or updated, or its attachments change: one at a time per item, and
/// only while holding a check slot. Changes while an item's check waits or runs ask
/// for one more check afterwards instead of another one alongside it.
#[derive(Clone)]
pub struct SolvabilityChecks(Arc<Checks>);

struct Checks {
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    pending: Mutex<PendingChecks>,
}

impl SolvabilityChecks {
    pub fn new(db: PgPool, cloudinary: Cloudinary, gemini: Gemini) -> Self {
        Self(Arc::new(Checks {
            db,
            cloudinary,
            gemini,
            pending: Mutex::default(),
        }))
    }

    /// Asks for the item to be checked again. No-ops when Gemini is not
    /// configured.
    pub fn request(&self, tenant_id: Uuid, item_id: Uuid) {
        if !self.0.gemini.classifier_configured() || !self.0.pending().ask(item_id) {
            return;
        }

        let checks = Arc::clone(&self.0);
        tokio::spawn(async move { checks.run(tenant_id, item_id).await });
    }
}

impl Checks {
    async fn run(&self, tenant_id: Uuid, item_id: Uuid) {
        loop {
            {
                // The semaphore is never closed, so the slot is always
                // granted; it is held until the check has finished.
                let _slot = CHECK_SLOTS.acquire().await;
                self.pending().begin(item_id);
                if let Err(err) =
                    check_and_store(&self.db, &self.cloudinary, &self.gemini, tenant_id, item_id)
                        .await
                {
                    tracing::warn!(%item_id, "Assignment solvability check failed: {err}");
                }
            }
            if !self.pending().finish(item_id) {
                return;
            }
        }
    }

    fn pending(&self) -> MutexGuard<'_, PendingChecks> {
        // Every update is a single step, so the map stays consistent even if
        // a holder panicked.
        self.pending.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// The items with a check waiting or running, each with whether it changed
/// since its check read it.
#[derive(Default)]
struct PendingChecks(HashMap<Uuid, bool>);

impl PendingChecks {
    /// Records a change to the item; true when no check is waiting or running
    /// for it yet, so one has to be started.
    fn ask(&mut self, item_id: Uuid) -> bool {
        match self.0.entry(item_id) {
            Entry::Occupied(mut changed) => {
                *changed.get_mut() = true;
                false
            }
            Entry::Vacant(entry) => {
                entry.insert(false);
                true
            }
        }
    }

    /// The check is about to read the item, so it sees every change so far.
    fn begin(&mut self, item_id: Uuid) {
        if let Some(changed) = self.0.get_mut(&item_id) {
            *changed = false;
        }
    }

    /// The check is done; true when the item changed after it was read and
    /// has to be checked once more.
    fn finish(&mut self, item_id: Uuid) -> bool {
        if self.0.get(&item_id) == Some(&true) {
            return true;
        }
        self.0.remove(&item_id);
        false
    }
}

async fn check_and_store(
    db: &PgPool,
    cloudinary: &Cloudinary,
    gemini: &Gemini,
    tenant_id: Uuid,
    item_id: Uuid,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let ctx = load_task_context(&mut *db.acquire().await?, tenant_id, item_id).await?;
    let Some(ctx) = ctx else {
        return Ok(());
    };

    // The group may have turned AI processing off while the check waited.
    if !ctx.ai_processing {
        return Ok(());
    }

    // Exams never get scanned or offered an automated solution.
    if ctx.category != ItemCategory::Assignment {
        return Ok(());
    }

    let media = load_media_blocks(cloudinary, &ctx.attachments).await;
    let mut input = Vec::with_capacity(media.len() + 1);
    input.push(InputContent::text(format_task_text(&ctx, media.len())));
    input.extend(media);

    let mut questions = BTreeMap::new();
    questions.insert(Q_SOLVABLE.to_owned(), solvable_question());

    let response = gemini.decide(input, questions).await?;
    let solvable = interpret(&response);

    let mut tx = db.begin().await?;
    let changed = sqlx::query!(
        r#"UPDATE items
           SET solvable = $2
           WHERE id = $1
             AND tenant_id = $3
             AND category = 'assignment'
             AND solvable IS DISTINCT FROM $2
           RETURNING visible_to"#,
        item_id,
        solvable,
        tenant_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    if let Some(task) = changed {
        publish(&mut *tx, [Notice::task(tenant_id, task.visible_to)]).await?;
    }
    tx.commit().await?;

    Ok(())
}

fn solvable_question() -> DecisionQuestion {
    DecisionQuestion::noul_with_criteria(
        "Can an accurate written answer be produced directly from this assignment text and its \
         attached files alone—either for the full assignment or for a concrete attached portion \
         of it?",
        "All information needed to accurately answer the task, or at least one concrete sub-task \
         of it, is present in the text or attached files: e.g. a complete math/science problem, \
         essay topic, grammar/translation task, or textbook/worksheet reference where all or some \
         of the referenced exercises are attached and readable (partial coverage such as only 2 \
         of 3 exercises attached still counts as true).",
        "No concrete part can be answered accurately from what is provided: references book \
         pages, worksheets, audio, or slides with none of that material attached; refers to \
         unstated class context (e.g. a question from last lesson or unfinished board notes); or \
         asks for a non-written action with nothing to answer (e.g. reading a chapter, studying \
         vocabulary, or bringing supplies).",
    )
}

fn interpret(response: &DecisionResponse) -> bool {
    if response.is_blocked_by_filter() {
        return false;
    }
    response
        .noul(Q_SOLVABLE)
        .is_some_and(|(p, _)| p >= SOLVABLE_THRESHOLD)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::gemini::{DecisionAnswer, PromptFeedback};
    use std::collections::HashMap;

    fn attachment(
        resource_type: ResourceType,
        format: &str,
        rendition: Option<&str>,
    ) -> TaskAttachment {
        TaskAttachment {
            asset_id: Uuid::nil(),
            original_name: None,
            resource_type,
            format: format.to_owned(),
            public_id: "asset".to_owned(),
            rendition_public_id: rendition.map(str::to_owned),
        }
    }

    fn task_with(attachments: Vec<TaskAttachment>) -> TaskContext {
        TaskContext {
            ai_processing: true,
            visible_to: None,
            category: ItemCategory::Assignment,
            item_type: None,
            title: "Task".to_owned(),
            subject_name: "Maths".to_owned(),
            course_name: None,
            description: String::new(),
            editor_note: String::new(),
            attachments,
        }
    }

    #[test]
    fn only_images_pdfs_and_converted_office_files_count_as_readable_media() {
        assert!(!task_with(vec![]).has_readable_media());
        assert!(!task_with(vec![attachment(ResourceType::Raw, "docx", None)]).has_readable_media());
        assert!(
            task_with(vec![attachment(
                ResourceType::Raw,
                "docx",
                Some("pdf-rendition")
            )])
            .has_readable_media()
        );
        assert!(task_with(vec![attachment(ResourceType::Image, "png", None)]).has_readable_media());

        let pdf = attachment(ResourceType::Image, "pdf", None);
        let media = pdf.readable_media().expect("a PDF is readable");
        assert!(media.is_pdf);
        let office = attachment(ResourceType::Raw, "docx", Some("pdf-rendition"));
        let media = office
            .readable_media()
            .expect("a converted office file is readable");
        assert_eq!(
            (media.public_id, media.format, media.is_pdf),
            ("pdf-rendition", "pdf", true)
        );
    }

    #[test]
    fn a_task_reads_differently_once_its_text_or_files_change() {
        let worksheet = attachment(ResourceType::Raw, "docx", None);
        let task = task_with(vec![worksheet.clone()]);
        assert!(task.reads_like(&task.clone()));

        let with_remark = TaskContext {
            editor_note: "Only a) and b)".to_owned(),
            ..task.clone()
        };
        assert!(!with_remark.reads_like(&task));

        let replaced = task_with(vec![TaskAttachment {
            asset_id: Uuid::max(),
            ..attachment(ResourceType::Image, "png", None)
        }]);
        let photo = task_with(vec![attachment(ResourceType::Image, "png", None)]);
        assert!(!replaced.reads_like(&photo));

        // Converted, the document can be read at last.
        let converted = task_with(vec![TaskAttachment {
            rendition_public_id: Some("pdf-rendition".to_owned()),
            ..worksheet
        }]);
        assert!(!converted.reads_like(&task));
    }

    #[test]
    fn a_turned_picture_reads_the_same() {
        let photo = attachment(ResourceType::Image, "jpg", None);
        let turned = TaskAttachment {
            public_id: "turned".to_owned(),
            ..photo.clone()
        };
        assert!(task_with(vec![turned]).reads_like(&task_with(vec![photo])));
    }

    #[test]
    fn marks_solvable_only_above_threshold_and_never_when_filtered() {
        let yes = DecisionResponse {
            answers: HashMap::from([(
                Q_SOLVABLE.to_owned(),
                DecisionAnswer::Noul {
                    noul: 0.91,
                    confidence: 0.91,
                },
            )]),
            prompt_feedback: None,
        };
        assert!(interpret(&yes));

        let no = DecisionResponse {
            answers: HashMap::from([(
                Q_SOLVABLE.to_owned(),
                DecisionAnswer::Noul {
                    noul: 0.42,
                    confidence: 0.58,
                },
            )]),
            prompt_feedback: None,
        };
        assert!(!interpret(&no));

        let blocked = DecisionResponse {
            answers: HashMap::from([(
                Q_SOLVABLE.to_owned(),
                DecisionAnswer::Noul {
                    noul: 0.99,
                    confidence: 0.99,
                },
            )]),
            prompt_feedback: Some(PromptFeedback {
                block_reason: Some("SAFETY".to_owned()),
            }),
        };
        assert!(!interpret(&blocked));
    }

    #[test]
    fn changes_while_a_check_waits_join_it() {
        let item = Uuid::new_v4();
        let mut pending = PendingChecks::default();

        assert!(pending.ask(item));
        assert!(!pending.ask(item));
        assert!(!pending.ask(item));

        pending.begin(item);
        assert!(!pending.finish(item));
        assert!(pending.ask(item), "a finished check is started anew");
    }

    #[test]
    fn a_change_while_a_check_runs_asks_for_one_more() {
        let item = Uuid::new_v4();
        let mut pending = PendingChecks::default();

        assert!(pending.ask(item));
        pending.begin(item);
        assert!(!pending.ask(item));
        assert!(!pending.ask(item));
        assert!(pending.finish(item));

        pending.begin(item);
        assert!(!pending.finish(item));
    }
}
