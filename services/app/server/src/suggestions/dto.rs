use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

/// What the overview suggests to the member just now.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionsDto {
    pub homework_question: Option<HomeworkQuestionDto>,
    /// When the suggestions change without anything else changing: when the
    /// member's next lesson today ends, or else when the next day starts.
    pub recheck_at: DateTime<Utc>,
}

/// Asks whether a lesson the member just had gave homework.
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

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnswerHomeworkQuestionDto {
    pub lesson_id: Uuid,
    pub lesson_date: NaiveDate,
    pub answer: HomeworkAnswer,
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
