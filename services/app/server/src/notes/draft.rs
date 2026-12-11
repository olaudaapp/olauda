//! Drafts a new note from the files a member uploaded for it: `gemini-4-hydrogen`
//! reads the board photos, worksheets or slides and fills in the note's form,
//! which the member checks and completes before creating the note.

use super::{
    dto::NoteDraftDto,
    service::{CONTENT_MAX_CHARS, TITLE_MAX_CHARS, TOPIC_MAX_CHARS},
};
use crate::{
    assets::{
        dto::UploadDto,
        image::Rotation,
        service::{AssetPurpose, AssetService, CLAIM_WINDOW_HOURS},
    },
    common::{
        cloudinary::{Cloudinary, ResourceType},
        gemini::{Gemini, GeminiError, HYDROGEN_MODEL, InputContent},
    },
    error::{AppError, AppResult, ErrorCode},
    items::solvable::{TaskAttachment, load_indexed_media_blocks},
    schedule::{dto::SubjectDto, service::ScheduleService},
    state::AppState,
};
use futures_util::future::join_all;
use serde::Deserialize;
use sqlx::PgPool;
use std::collections::HashMap;
use tokio::sync::Semaphore;
use uuid::Uuid;

/// A draft holds its files (up to the media byte limit, and their encoded
/// copy) until Gemini has answered, so only a few may at once.
static DRAFT_SLOTS: Semaphore = Semaphore::const_new(2);

/// The topics of a subject the model is offered to reuse, the most recent
/// first, so notes of one unit end up on the same shelf.
const TOPICS_PER_SUBJECT: usize = 12;
const TOPICS_LOOKED_AT: i64 = 300;

/// Shorter than the note's limit, so the answer stays a study note rather
/// than a transcript of every word on a worksheet.
const REQUESTED_CONTENT_CHARS: usize = 6_000;

const SYSTEM_INSTRUCTION: &str = "You turn photos, scans and documents from a school lesson \
     into a student's note for their class's shared notes, and return strictly valid JSON \
     matching the provided schema.";

pub struct NoteDrafts {
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    schedule: ScheduleService,
    assets: AssetService,
}

impl NoteDrafts {
    pub fn from_state(s: &AppState) -> Self {
        Self {
            db: s.db.clone(),
            cloudinary: s.cloudinary.clone(),
            gemini: s.gemini.clone(),
            schedule: ScheduleService::from_state(s),
            assets: AssetService::from_state(s),
        }
    }

    /// Whether a draft can be asked for at all, checked before the caller
    /// spends a rate-limit allowance on it.
    pub fn ensure_available(&self) -> AppResult<()> {
        if self.gemini.generation_configured() {
            Ok(())
        } else {
            Err(gemini_not_configured())
        }
    }

    /// Reads the uploads of `uploader` that no note or task holds yet and
    /// drafts a note of `tenant_id` from them, turning pictures upright on
    /// the way.
    pub async fn draft(
        &self,
        tenant_id: Uuid,
        uploader: Uuid,
        asset_ids: &[Uuid],
    ) -> AppResult<NoteDraftDto> {
        self.ensure_available()?;

        let uploads = self.unattached_uploads(uploader, asset_ids).await?;
        let subjects = self.schedule.get_subjects(tenant_id).await?;
        let topics = self.recent_topics(tenant_id).await?;
        let prompt = build_prompt(&subjects, &topics, &uploads);

        // The semaphore is never closed, so the slot is always granted.
        let slot = DRAFT_SLOTS.acquire().await.ok();
        let media = load_indexed_media_blocks(&self.cloudinary, &uploads).await;
        // Office files are readable only once converted, which takes a moment
        // after their upload.
        if media.is_empty() {
            return Err(AppError::UnsupportedFile);
        }
        let sent: Vec<SentFile> = media
            .iter()
            .map(|(index, _)| SentFile {
                upload: *index,
                is_picture: uploads[*index].is_image(),
            })
            .collect();
        let mut input = Vec::with_capacity(media.len() * 2 + 1);
        for (number, (_, block)) in (1..).zip(media) {
            let kind = if sent[number - 1].is_picture {
                "picture"
            } else {
                "document"
            };
            input.push(InputContent::text(format!("File {number} ({kind}):")));
            input.push(block);
        }
        input.push(InputContent::text(prompt));

        let raw: RawNoteDraft = self
            .gemini
            .interact_json(
                HYDROGEN_MODEL,
                input,
                Some(SYSTEM_INSTRUCTION),
                Some("low"),
                response_schema(),
            )
            .await
            .map_err(|err| {
                tracing::warn!("Gemini note draft failed: {err}");
                match err {
                    GeminiError::NotConfigured => gemini_not_configured(),
                    _ => AppError::Upstream {
                        code: ErrorCode::GeminiUnreachable,
                        message: "Couldn't draft a note from the files.",
                    },
                }
            })?;
        drop(slot);

        let turned_files = self
            .turn_pictures(uploader, asset_ids, &raw.turns(&sent))
            .await;
        Ok(raw.into_draft(&subjects, turned_files))
    }

    /// Turns the pictures the model found sideways or upside down. A picture
    /// that can't be turned stays as it is rather than failing the draft.
    async fn turn_pictures(
        &self,
        uploader: Uuid,
        asset_ids: &[Uuid],
        turns: &[(usize, Rotation)],
    ) -> Vec<UploadDto> {
        let turning = turns.iter().map(|&(upload, turn)| async move {
            self.assets
                .turn_unattached_image(uploader, asset_ids[upload], turn)
                .await
                .inspect_err(|err| tracing::warn!("Turning a note draft picture failed: {err:?}"))
                .ok()
        });
        join_all(turning).await.into_iter().flatten().collect()
    }

    /// The uploads in the order they were given; fails unless every one is a
    /// file of `uploader` that could still be attached.
    async fn unattached_uploads(
        &self,
        uploader: Uuid,
        asset_ids: &[Uuid],
    ) -> AppResult<Vec<TaskAttachment>> {
        let mut unique = asset_ids.to_vec();
        unique.sort_unstable();
        unique.dedup();
        if unique.len() != asset_ids.len() {
            return Err(AppError::UploadUnavailable);
        }

        let rows = sqlx::query!(
            r#"SELECT a.original_name,
                      a.resource_type AS "resource_type!: ResourceType",
                      a.format AS "format!",
                      a.public_id AS "public_id!",
                      rendition.public_id AS "rendition_public_id?"
               FROM unnest($1::uuid[]) WITH ORDINALITY AS requested (id, position)
               JOIN assets a ON a.id = requested.id
               LEFT JOIN assets rendition ON rendition.id = a.rendition_id
               WHERE a.purpose = $2 AND a.uploaded_by = $3 AND a.claimed_at IS NULL
                 AND a.uploaded_at > now() - make_interval(hours => $4)
               ORDER BY requested.position"#,
            asset_ids,
            AssetPurpose::Attachment as AssetPurpose,
            uploader,
            CLAIM_WINDOW_HOURS
        )
        .fetch_all(&self.db)
        .await?;

        if rows.len() != asset_ids.len() {
            return Err(AppError::UploadUnavailable);
        }

        Ok(rows
            .into_iter()
            .map(|row| TaskAttachment {
                original_name: row.original_name,
                resource_type: row.resource_type,
                format: row.format,
                public_id: row.public_id,
                rendition_public_id: row.rendition_public_id,
            })
            .collect())
    }

    /// The topics the group's notes already use, by subject.
    async fn recent_topics(&self, tenant_id: Uuid) -> AppResult<HashMap<Uuid, Vec<String>>> {
        let rows = sqlx::query!(
            r#"SELECT subject_id AS "subject_id!", topic AS "topic!"
               FROM notes
               WHERE tenant_id = $1 AND subject_id IS NOT NULL AND topic IS NOT NULL
               GROUP BY subject_id, topic
               ORDER BY max(created_at) DESC
               LIMIT $2"#,
            tenant_id,
            TOPICS_LOOKED_AT
        )
        .fetch_all(&self.db)
        .await?;

        let mut by_subject: HashMap<Uuid, Vec<String>> = HashMap::new();
        for row in rows {
            let topics = by_subject.entry(row.subject_id).or_default();
            if topics.len() < TOPICS_PER_SUBJECT {
                topics.push(row.topic);
            }
        }
        Ok(by_subject)
    }
}

fn gemini_not_configured() -> AppError {
    AppError::Upstream {
        code: ErrorCode::GeminiNotConfigured,
        message: "Gemini API key is not configured.",
    }
}

/// A file as the model was shown it, numbered from 1 in this order.
#[derive(Debug, Clone, Copy)]
struct SentFile {
    /// Its position among the uploads.
    upload: usize,
    is_picture: bool,
}

#[derive(Debug, Deserialize)]
struct RawTurn {
    file: i64,
    degrees: i64,
}

#[derive(Debug, Default, Deserialize)]
struct RawNoteDraft {
    #[serde(default)]
    title: String,
    #[serde(default)]
    subject_key: Option<String>,
    #[serde(default)]
    topic: Option<String>,
    #[serde(default)]
    content: String,
    #[serde(default)]
    turns: Vec<RawTurn>,
}

impl RawNoteDraft {
    /// The uploads to turn clockwise, by position: pictures only, once each.
    fn turns(&self, sent: &[SentFile]) -> Vec<(usize, Rotation)> {
        let mut turns: Vec<(usize, Rotation)> = Vec::new();
        for raw in &self.turns {
            let Some(file) = usize::try_from(raw.file)
                .ok()
                .and_then(|number| number.checked_sub(1))
                .and_then(|index| sent.get(index))
            else {
                continue;
            };
            let Some(turn) = i16::try_from(raw.degrees)
                .ok()
                .and_then(Rotation::from_degrees)
            else {
                continue;
            };
            if file.is_picture && !turns.iter().any(|(upload, _)| *upload == file.upload) {
                turns.push((file.upload, turn));
            }
        }
        turns
    }

    /// Fits the model's answer into what the note's form takes; anything out
    /// of bounds is cut down rather than refused, since the member edits it.
    fn into_draft(self, subjects: &[SubjectDto], turned_files: Vec<UploadDto>) -> NoteDraftDto {
        let subject_id = self
            .subject_key
            .as_deref()
            .and_then(|key| key.trim().strip_prefix('s'))
            .and_then(|index| index.parse::<usize>().ok())
            .and_then(|index| subjects.get(index))
            .map(|subject| subject.id);

        let topic = single_line(self.topic.as_deref().unwrap_or_default(), TOPIC_MAX_CHARS);
        let content = self.content.replace("\r\n", "\n");

        NoteDraftDto {
            title: single_line(&self.title, TITLE_MAX_CHARS),
            subject_id,
            topic: (!topic.is_empty()).then_some(topic),
            content: truncate_chars(content.trim(), CONTENT_MAX_CHARS)
                .trim_end()
                .to_owned(),
            turned_files,
        }
    }
}

/// `text` on one line without control characters, at most `max_chars` long.
fn single_line(text: &str, max_chars: usize) -> String {
    let joined = text
        .split(|c: char| c.is_whitespace() || c.is_control())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    truncate_chars(&joined, max_chars).trim_end().to_owned()
}

fn truncate_chars(text: &str, max_chars: usize) -> &str {
    match text.char_indices().nth(max_chars) {
        Some((end, _)) => &text[..end],
        None => text,
    }
}

fn build_prompt(
    subjects: &[SubjectDto],
    topics: &HashMap<Uuid, Vec<String>>,
    uploads: &[TaskAttachment],
) -> String {
    use std::fmt::Write;

    let mut out = String::new();
    let _ = writeln!(
        out,
        "The attached files are what a student brought home from one lesson: photos of the board or of a notebook, worksheets, scans, or slides. Write the note a classmate who missed the lesson would study from."
    );

    let _ = writeln!(out, "\n## Fields");
    let _ = writeln!(
        out,
        "- Write `title`, `topic` and `content` in the language the material is written in."
    );
    let _ = writeln!(
        out,
        "- `title`: what the lesson covered, like a heading in a notebook, at most 60 characters (for example \"Linear functions\" or \"Causes of World War I\"). No date and no subject name."
    );
    let _ = writeln!(
        out,
        "- `subject_key`: the key of the group subject below that the material most likely belongs to. Pick the closest match even when unsure; null only when the material fits none of them at all."
    );
    let _ = writeln!(
        out,
        "- `topic`: the unit or chapter of the course the lesson belongs to, at most {TOPIC_MAX_CHARS} characters (for example \"Analysis\" for a lesson on derivatives). When the material belongs to one of the subject's existing topics below, reuse it spelled exactly the same. Null when no unit is apparent."
    );
    let _ = writeln!(
        out,
        "- `content`: everything the material teaches, faithfully taken over and clearly structured: definitions, rules, formulas, worked examples, and the results of exercises. At most {REQUESTED_CONTENT_CHARS} characters. Leave out what isn't lesson content, such as names, page numbers, or decoration. If a file can't be read or shows no lesson material, rely on the others."
    );

    let _ = writeln!(
        out,
        "- `turns`: for every picture (not documents), by its number from the label before it, how many degrees clockwise it must be turned so its text, handwriting, worksheet, or board reads upright: 90 when the top of the content points to the left, 180 when it is upside down, 270 when the top points to the right, and 0 when it is already upright or has no clear orientation."
    );

    let _ = writeln!(out, "\n## Formatting of `content`");
    let _ = writeln!(
        out,
        "- Plain text only: short paragraphs, and lists with \"- \" at the start of a line (nested items indented by two spaces). A short line ending in a colon may introduce a part, such as \"Formulas:\"."
    );
    let _ = writeln!(
        out,
        "- Never use headings with #, bold, italics, tables, code blocks, or LaTeX. Write formulas in plain text with Unicode symbols (x², √x, π, ≤, →)."
    );
    let _ = writeln!(
        out,
        "- Output only the note itself: no greetings, no remarks about the files, the student, or yourself."
    );

    let names: Vec<&str> = uploads
        .iter()
        .filter_map(|upload| upload.original_name.as_deref())
        .collect();
    if !names.is_empty() {
        let _ = writeln!(out, "\n## File names\n{}", names.join(", "));
    }

    let _ = writeln!(out, "\n## Group subjects");
    if subjects.is_empty() {
        let _ = writeln!(out, "(none, so `subject_key` is null)");
    }
    for (index, subject) in subjects.iter().enumerate() {
        let _ = write!(out, "- subject_key=s{index} name={:?}", subject.name);
        if let Some(subject_topics) = topics.get(&subject.id) {
            let _ = write!(out, " existing_topics={subject_topics:?}");
        }
        let _ = writeln!(out);
    }

    out
}

fn response_schema() -> serde_json::Value {
    serde_json::json!({
        "type": "object",
        "properties": {
            "title": { "type": "string" },
            "subject_key": { "type": ["string", "null"] },
            "topic": { "type": ["string", "null"] },
            "content": { "type": "string" },
            "turns": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "file": { "type": "integer", "minimum": 1 },
                        "degrees": { "type": "integer" }
                    },
                    "required": ["file", "degrees"]
                }
            }
        },
        "required": ["title", "subject_key", "topic", "content", "turns"]
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::group_type::SubjectCategory;

    fn subject(id: u128, name: &str) -> SubjectDto {
        SubjectDto {
            id: Uuid::from_u128(id),
            name: name.to_owned(),
            category: SubjectCategory::Core,
            is_dalton: false,
            courses: Vec::new(),
        }
    }

    fn raw(subject_key: Option<&str>) -> RawNoteDraft {
        RawNoteDraft {
            title: "Lineare Funktionen".to_owned(),
            subject_key: subject_key.map(str::to_owned),
            topic: Some("Analysis".to_owned()),
            content: "Steigung:\n- m = Δy / Δx".to_owned(),
            turns: Vec::new(),
        }
    }

    #[test]
    fn subject_keys_name_the_group_subjects_by_position() {
        let subjects = [subject(1, "german"), subject(2, "math")];

        assert_eq!(
            raw(Some("s1")).into_draft(&subjects, Vec::new()).subject_id,
            Some(Uuid::from_u128(2))
        );
        assert_eq!(
            raw(Some("s2")).into_draft(&subjects, Vec::new()).subject_id,
            None
        );
        assert_eq!(
            raw(Some("math"))
                .into_draft(&subjects, Vec::new())
                .subject_id,
            None
        );
        assert_eq!(raw(None).into_draft(&subjects, Vec::new()).subject_id, None);
    }

    #[test]
    fn fits_the_answer_into_the_form() {
        let draft = RawNoteDraft {
            title: format!("  Die\n{}  ", "x".repeat(TITLE_MAX_CHARS)),
            subject_key: None,
            topic: Some("   ".to_owned()),
            content: format!("\r\n{}", "ä".repeat(CONTENT_MAX_CHARS + 5)),
            turns: Vec::new(),
        }
        .into_draft(&[], Vec::new());

        assert!(draft.title.starts_with("Die x"));
        assert_eq!(draft.title.chars().count(), TITLE_MAX_CHARS);
        assert_eq!(draft.topic, None);
        assert_eq!(draft.content.chars().count(), CONTENT_MAX_CHARS);
    }

    #[test]
    fn keeps_the_lines_of_the_text() {
        let draft = raw(Some("s0")).into_draft(&[subject(1, "math")], Vec::new());

        assert_eq!(draft.content, "Steigung:\n- m = Δy / Δx");
        assert_eq!(draft.topic.as_deref(), Some("Analysis"));
    }

    #[test]
    fn turns_only_pictures_and_each_once() {
        // Upload 1 was unreadable, so the model saw uploads 0, 2 and 3.
        let sent = [
            SentFile {
                upload: 0,
                is_picture: true,
            },
            SentFile {
                upload: 2,
                is_picture: false,
            },
            SentFile {
                upload: 3,
                is_picture: true,
            },
        ];
        let draft = RawNoteDraft {
            turns: [
                (1, 90),
                (2, 180),
                (3, 270),
                (3, 90),
                (4, 90),
                (0, 90),
                (-1, 90),
            ]
            .into_iter()
            .map(|(file, degrees)| RawTurn { file, degrees })
            .collect(),
            ..RawNoteDraft::default()
        };

        assert_eq!(
            draft.turns(&sent),
            [(0, Rotation::Deg90), (3, Rotation::Deg270)]
        );
    }

    #[test]
    fn upright_pictures_stay() {
        let sent = [SentFile {
            upload: 0,
            is_picture: true,
        }];
        let draft = RawNoteDraft {
            turns: vec![
                RawTurn {
                    file: 1,
                    degrees: 0,
                },
                RawTurn {
                    file: 1,
                    degrees: 45,
                },
            ],
            ..RawNoteDraft::default()
        };

        assert!(draft.turns(&sent).is_empty());
    }

    #[test]
    fn offers_each_subject_with_its_topics() {
        let subjects = [subject(1, "math"), subject(2, "Spanisch")];
        let topics = HashMap::from([(Uuid::from_u128(1), vec!["Analysis".to_owned()])]);
        let uploads = [TaskAttachment {
            original_name: Some("Tafel.jpg".to_owned()),
            resource_type: ResourceType::Image,
            format: "jpg".to_owned(),
            public_id: "tasks/abc".to_owned(),
            rendition_public_id: None,
        }];

        let prompt = build_prompt(&subjects, &topics, &uploads);

        assert!(prompt.contains("- subject_key=s0 name=\"math\" existing_topics=[\"Analysis\"]\n"));
        assert!(prompt.contains("- subject_key=s1 name=\"Spanisch\"\n"));
        assert!(prompt.contains("Tafel.jpg"));
    }
}
