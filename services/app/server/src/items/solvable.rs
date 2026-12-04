//! Classifies whether an assignment contains all the information needed to
//! generate a complete solution directly (hidden metric, never shown directly
//! to users). Exams are never scanned.

use super::category::{ItemCategory, ItemType};
use crate::{
    common::{
        cloudinary::{Cloudinary, ResourceType},
        gemini::{DecisionQuestion, DecisionResponse, Gemini, InputContent},
    },
    realtime::event::{GroupTopic, Notice, publish},
};
use sqlx::PgPool;
use std::collections::BTreeMap;
use uuid::Uuid;

const Q_SOLVABLE: &str = "solvable";
/// High threshold so the solution button only appears when all required source
/// material is genuinely present.
const SOLVABLE_THRESHOLD: f64 = 0.75;
/// Bounds how much attachment data is downloaded and sent per scan/generation.
const MAX_MEDIA_FILES: usize = 8;
const MAX_TOTAL_MEDIA_BYTES: usize = 12 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct TaskAttachment {
    pub original_name: Option<String>,
    pub resource_type: ResourceType,
    pub format: String,
    pub public_id: String,
    pub rendition_public_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct TaskContext {
    pub category: ItemCategory,
    pub item_type: Option<ItemType>,
    pub title: String,
    pub subject_name: String,
    pub course_name: Option<String>,
    pub description: String,
    pub editor_note: String,
    pub attachments: Vec<TaskAttachment>,
}

/// Loads the task's text fields and attachment asset metadata for solvability
/// scanning or solution generation.
pub async fn load_task_context(
    db: &PgPool,
    tenant_id: Uuid,
    item_id: Uuid,
) -> sqlx::Result<Option<TaskContext>> {
    let row = sqlx::query!(
        r#"SELECT i.category AS "category: ItemCategory",
                  i.type AS "item_type: ItemType",
                  i.title,
                  COALESCE(s.name, i.custom_subject) AS "subject_name!",
                  c.name AS "course_name?",
                  COALESCE(i.description, '') AS "description!",
                  COALESCE(i.editor_note, '') AS "editor_note!"
           FROM items i
           LEFT JOIN subjects s ON s.id = i.subject_id
           LEFT JOIN courses c ON c.id = i.course_id
           WHERE i.id = $1 AND i.tenant_id = $2"#,
        item_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let Some(row) = row else {
        return Ok(None);
    };

    let attachment_rows = sqlx::query!(
        r#"SELECT a.original_name,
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
    .fetch_all(db)
    .await?;

    let attachments = attachment_rows
        .into_iter()
        .map(|a| TaskAttachment {
            original_name: a.original_name,
            resource_type: a.resource_type,
            format: a.format,
            public_id: a.public_id,
            rendition_public_id: a.rendition_public_id,
        })
        .collect();

    Ok(Some(TaskContext {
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
/// renditions) up to the file and byte limits.
pub async fn load_media_blocks(
    cloudinary: &Cloudinary,
    attachments: &[TaskAttachment],
) -> Vec<InputContent> {
    let mut blocks = Vec::new();
    let mut total_bytes = 0usize;

    for attachment in attachments {
        if blocks.len() >= MAX_MEDIA_FILES {
            break;
        }

        let target = match attachment.resource_type {
            ResourceType::Image if attachment.format == "pdf" => Some((
                attachment.public_id.as_str(),
                ResourceType::Image,
                "pdf",
                true,
            )),
            ResourceType::Image => Some((
                attachment.public_id.as_str(),
                ResourceType::Image,
                attachment.format.as_str(),
                false,
            )),
            ResourceType::Raw => attachment
                .rendition_public_id
                .as_deref()
                .map(|pdf_id| (pdf_id, ResourceType::Image, "pdf", true)),
        };

        let Some((public_id, resource_type, format, is_pdf)) = target else {
            continue;
        };

        match cloudinary.download(public_id, resource_type, format).await {
            Ok(bytes) => {
                if bytes.is_empty() || total_bytes + bytes.len() > MAX_TOTAL_MEDIA_BYTES {
                    continue;
                }
                total_bytes += bytes.len();
                if is_pdf {
                    blocks.push(InputContent::pdf(&bytes));
                } else {
                    blocks.push(InputContent::image(&bytes, mime_for_image_format(format)));
                }
            }
            Err(err) => {
                tracing::warn!(
                    public_id,
                    "Failed to download attachment for Gemini task analysis: {err}"
                );
            }
        }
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

/// Runs the solvability check in the background after an assignment is created
/// or updated. No-ops immediately when Gemini is not configured.
pub fn spawn_check(
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    tenant_id: Uuid,
    item_id: Uuid,
) {
    if !gemini.is_configured() {
        return;
    }

    tokio::spawn(async move {
        if let Err(err) = check_and_store(&db, &cloudinary, &gemini, tenant_id, item_id).await {
            tracing::warn!(%item_id, "Assignment solvability check failed: {err}");
        }
    });
}

async fn check_and_store(
    db: &PgPool,
    cloudinary: &Cloudinary,
    gemini: &Gemini,
    tenant_id: Uuid,
    item_id: Uuid,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let Some(ctx) = load_task_context(db, tenant_id, item_id).await? else {
        return Ok(());
    };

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
    let changed = sqlx::query_scalar!(
        r#"UPDATE items
           SET solvable = $2
           WHERE id = $1
             AND tenant_id = $3
             AND category = 'assignment'
             AND solvable IS DISTINCT FROM $2
           RETURNING id"#,
        item_id,
        solvable,
        tenant_id
    )
    .fetch_optional(&mut *tx)
    .await?
    .is_some();

    if changed {
        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Tasks)]).await?;
    }
    tx.commit().await?;

    Ok(())
}

fn solvable_question() -> DecisionQuestion {
    DecisionQuestion::noul_with_criteria(
        "Does this school assignment contain all the necessary information, text, questions, or \
         attached worksheets/book pages for an AI or student to produce a complete and accurate \
         solution directly?",
        "Self-contained assignment where all required data is present: either the prompt itself \
         specifies the complete task (e.g. 'Write a 200-word essay discussing whether police \
         should be able to do random searches', a math problem written out, or a self-contained \
         topic prompt), OR it references textbook/worksheet pages or exercises and the \
         corresponding pages, worksheets, or images are attached and readable.",
        "Missing required source material or context: references textbook pages, worksheets, \
         exercises, audio/video, or external materials (e.g. 'page 37 task 8-10', 'finish the \
         worksheet') WITHOUT attaching the actual pages/content, OR refers to unspecified \
         in-class context (e.g. 'write an essay about last lesson's question', 'continue from \
         today's board notes') that is not included.",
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
}
