//! The group's notes, kept by course: what was covered in a lesson, and
//! anything else worth knowing that isn't a task.

use super::{AgentFile, Done, Tools, agent_files, moved_to};
use crate::{
    common::{permission::Permission, validated_json::validated},
    error::{AppError, AppResult},
    identity::content_actor::ContentActor,
    items::dto::ItemSubjectDto,
    notes::{
        dto::{CreateNoteDto, NoteLessonDto, NotesQuery, UpdateNoteDto},
        service::NotesService,
    },
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize, de::IgnoredAny};
use utoipa::ToSchema;
use uuid::Uuid;

/// An argument from when notes still had topics. Assistants keep the tools as
/// they were when they connected, so one that still gives a topic is not
/// refused. Its schema no longer offers it.
type FormerArgument = IgnoredAny;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListNotesArgs {
    pub group_id: Uuid,
    pub subject_id: Option<Uuid>,
    pub course_id: Option<Uuid>,
    #[serde(default, rename = "topic")]
    #[schema(ignore)]
    _topic: FormerArgument,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NoteArgs {
    pub group_id: Uuid,
    pub note_id: Uuid,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateNoteArgs {
    pub group_id: Uuid,
    #[schema(min_length = 1, max_length = 80)]
    pub title: String,
    pub subject_id: Uuid,
    /// One of the subject's courses, when the note is for that course only.
    pub course_id: Option<Uuid>,
    /// Plain text, no Markdown. A line starting with `- ` becomes a bullet.
    #[schema(max_length = 10000)]
    pub content: Option<String>,
    /// The lesson of the schedule the note is about, past or still ahead, with
    /// `lessonDate`.
    pub lesson_id: Option<Uuid>,
    /// The day of that lesson, `YYYY-MM-DD`.
    pub lesson_date: Option<NaiveDate>,
    #[serde(default, rename = "topic")]
    #[schema(ignore)]
    _topic: FormerArgument,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateNoteArgs {
    pub group_id: Uuid,
    pub note_id: Uuid,
    #[schema(nullable = false, min_length = 1, max_length = 80)]
    pub title: Option<String>,
    /// Moves the note to this subject, for everyone who takes it unless
    /// `courseId` is given too.
    #[schema(nullable = false)]
    pub subject_id: Option<Uuid>,
    /// One of the subject's courses, always with `subjectId`.
    #[schema(nullable = false)]
    pub course_id: Option<Uuid>,
    /// Replaces the whole text. Plain text, no Markdown. A line starting with
    /// `- ` becomes a bullet.
    #[schema(nullable = false, max_length = 10000)]
    pub content: Option<String>,
    /// Links the note to this lesson of the schedule, with `lessonDate`.
    #[schema(nullable = false)]
    pub lesson_id: Option<Uuid>,
    /// The day of that lesson, `YYYY-MM-DD`.
    #[schema(nullable = false)]
    pub lesson_date: Option<NaiveDate>,
    #[serde(default, rename = "topic")]
    #[schema(ignore)]
    _topic: FormerArgument,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentNoteSummary {
    id: Uuid,
    title: String,
    subject: String,
    course: Option<String>,
    /// The start of the text; get_note has all of it.
    excerpt: String,
    file_count: u32,
    lesson_date: Option<NaiveDate>,
    created_by: Option<String>,
    updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentNote {
    id: Uuid,
    title: String,
    subject: String,
    course: Option<String>,
    content: String,
    files: Vec<AgentFile>,
    lesson_id: Option<Uuid>,
    lesson_date: Option<NaiveDate>,
    created_by: Option<String>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl Tools<'_> {
    pub(super) async fn list_notes(&self, args: ListNotesArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let notes = NotesService::from_state(self.state);
        let (list, names) = tokio::try_join!(
            notes.get_notes(
                group.tenant_id,
                self.user_id(),
                NotesQuery {
                    personalized: true,
                    ..NotesQuery::default()
                },
            ),
            self.subject_names(),
        )?;

        Ok(list
            .notes
            .into_iter()
            .filter(|note| args.subject_id.is_none_or(|id| note.subject_id == Some(id)))
            // The list also holds the other courses of the member's level, which
            // only answer when asked for.
            .filter(|note| match args.course_id {
                Some(id) => note.course_id == Some(id),
                None => note.takes_course,
            })
            .map(|note| AgentNoteSummary {
                id: note.id,
                title: note.title,
                subject: names.subject(&note.subject_name),
                course: note
                    .course_name
                    .as_deref()
                    .map(|course| names.course(course)),
                excerpt: note.excerpt,
                file_count: note.attachment_count,
                lesson_date: note.lesson_date,
                created_by: note.created_by_name,
                updated_at: note.updated_at,
            })
            .collect::<Vec<_>>())
    }

    pub(super) async fn get_note(&self, args: NoteArgs) -> AppResult<impl Serialize> {
        let group = self.group(args.group_id).await?;
        let notes = NotesService::from_state(self.state);
        let (note, names) = tokio::try_join!(
            notes.get_note(group.tenant_id, self.user_id(), args.note_id, false,),
            self.subject_names(),
        )?;

        Ok(AgentNote {
            id: note.id,
            title: note.title,
            subject: names.subject(&note.subject_name),
            course: note
                .course_name
                .as_deref()
                .map(|course| names.course(course)),
            content: note.content,
            files: agent_files(note.attachments),
            lesson_id: note.lesson_id,
            lesson_date: note.lesson_date,
            created_by: note.created_by_name,
            created_at: note.created_at,
            updated_at: note.updated_at,
        })
    }

    pub(super) async fn create_note(&self, args: CreateNoteArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        group.require(Permission::CreateNotes)?;
        let dto = CreateNoteDto {
            title: args.title,
            subject: ItemSubjectDto::Group {
                subject_id: args.subject_id,
                course_id: args.course_id,
            },
            content: args.content,
            lesson: lesson_taken_in(args.lesson_id, args.lesson_date)?,
            attachment_ids: Vec::new(),
        };
        validated(&dto)?;

        let id = NotesService::from_state(self.state)
            .create_note(group.tenant_id, ContentActor::from_context(&group)?, &dto)
            .await?;
        Ok(Done { id })
    }

    pub(super) async fn update_note(&self, args: UpdateNoteArgs) -> AppResult<Done> {
        let group = self.group(args.group_id).await?;
        let dto = UpdateNoteDto {
            title: args.title,
            subject: moved_to(args.subject_id, args.course_id)?,
            content: args.content,
            lesson: lesson_taken_in(args.lesson_id, args.lesson_date)?.map(Some),
        };
        validated(&dto)?;

        NotesService::from_state(self.state)
            .update_note(
                group.tenant_id,
                args.note_id,
                ContentActor::from_context(&group)?,
                &dto,
            )
            .await?;
        Ok(Done { id: args.note_id })
    }
}

fn lesson_taken_in(
    lesson_id: Option<Uuid>,
    lesson_date: Option<NaiveDate>,
) -> AppResult<Option<NoteLessonDto>> {
    match (lesson_id, lesson_date) {
        (Some(lesson_id), Some(date)) => Ok(Some(NoteLessonDto { lesson_id, date })),
        (None, None) => Ok(None),
        _ => Err(AppError::bad_request(
            "Give lessonId and lessonDate together, or neither.",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use utoipa::PartialSchema;

    #[test]
    fn a_topic_is_accepted_but_no_longer_offered() {
        let group = "00000000-0000-0000-0000-000000000001";
        let list = json!({ "groupId": group, "topic": "Analysis" });
        assert!(serde_json::from_value::<ListNotesArgs>(list).is_ok());
        let create = json!({
            "groupId": group, "title": "Slope", "subjectId": group, "topic": "Analysis",
        });
        assert!(serde_json::from_value::<CreateNoteArgs>(create).is_ok());
        let update = json!({ "groupId": group, "noteId": group, "topic": null });
        assert!(serde_json::from_value::<UpdateNoteArgs>(update).is_ok());

        for schema in [
            ListNotesArgs::schema(),
            CreateNoteArgs::schema(),
            UpdateNoteArgs::schema(),
        ] {
            let schema = serde_json::to_value(schema).unwrap();
            assert!(schema["properties"].get("topic").is_none(), "{schema}");
        }
    }
}
