use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

/// What home suggests to the member just now.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionsDto {
    pub homework_question: Option<HomeworkQuestionDto>,
    /// When the suggestions change without anything else changing: when the
    /// member's next lesson today ends, or else when the next day starts.
    pub recheck_at: DateTime<Utc>,
}

/// One of the group's lessons on a day it takes place.
#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct LessonHomeworkQuery {
    pub lesson_id: Uuid,
    pub date: NaiveDate,
}

/// What the group knows about the homework due in a lesson, beyond the tasks
/// it has for it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LessonHomeworkDto {
    pub homework: KnownHomework,
    /// For a member who may tell and has not yet, while it is `unsure`, unless
    /// an exam takes up the lesson.
    pub question: Option<HomeworkQuestionDto>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum KnownHomework {
    /// Nobody can tell: the course's lesson before is still ahead, or there
    /// was none lately. Also for a lesson that has begun.
    Unknown,
    /// The lesson before may have given homework.
    Unsure,
    /// It gave homework that nobody has added.
    Missing,
    /// It gave none, or none that is not in the group yet.
    Settled,
}

/// Asks whether a lesson the member had gave homework.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HomeworkQuestionDto {
    pub lesson_id: Uuid,
    pub lesson_date: NaiveDate,
    pub subject_id: Uuid,
    /// A `courses.subjects.*` key or the name the group owner typed.
    pub subject_name: String,
    pub course_id: Option<Uuid>,
    pub course_name: Option<String>,
    /// The day the course meets next, which homework is usually due on;
    /// unknown when it does not meet within two weeks.
    pub next_lesson_date: Option<NaiveDate>,
}

/// From one day to another, both included.
#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct GivenHomeworkQuery {
    pub from: NaiveDate,
    pub to: NaiveDate,
}

/// Whether a lesson gave homework, where the group's answers make it clear.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct GivenHomeworkDto {
    pub lesson_id: Uuid,
    pub lesson_date: NaiveDate,
    pub gave_homework: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnswerHomeworkQuestionDto {
    pub lesson_id: Uuid,
    pub lesson_date: NaiveDate,
    pub answer: HomeworkAnswer,
}

/// The days a member catches up on with the recap.
#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RecapDaysDto {
    /// More than the recap reaches back.
    #[validate(length(min = 1, max = 100))]
    pub days: Vec<NaiveDate>,
}

/// `dismissed` hides the question without counting as an answer. The names
/// are stored.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum HomeworkAnswer {
    Yes,
    No,
    Dismissed,
}

impl HomeworkAnswer {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Yes => "yes",
            Self::No => "no",
            Self::Dismissed => "dismissed",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_answers_match_their_names_in_requests() {
        for answer in [
            HomeworkAnswer::Yes,
            HomeworkAnswer::No,
            HomeworkAnswer::Dismissed,
        ] {
            assert_eq!(
                serde_json::to_value(answer).unwrap(),
                serde_json::json!(answer.as_str())
            );
        }
    }
}
