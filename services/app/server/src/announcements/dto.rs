use crate::{
    group::dto::ScheduleSubDto,
    holidays::dto::SaveDayOffDto,
    schedule::dto::{LessonDto, SaveShortDaysDto},
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

/// Announcements are read at a glance, so they stay as short as an SMS.
pub const CONTENT_MAX_CHARS: usize = 160;

/// An announcement as one member sees it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementDto {
    pub id: Uuid,
    pub content: String,
    pub important: bool,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub read: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateAnnouncementDto {
    pub content: String,
    #[serde(default)]
    pub important: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementSuggestionRequestDto {
    pub content: String,
    #[serde(default)]
    pub important: bool,
}

/// What could be done with an announcement before it is published. At most one
/// of the suggestions is made at a time.
#[derive(Debug, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementSuggestionDto {
    /// Whether the announcement sounds urgent enough to mark as important.
    pub suggest_important: bool,
    /// The changes of the schedule the announcement tells of, if the author
    /// may enter them and they are not entered yet.
    pub schedule_changes: Option<SuggestedScheduleChangesDto>,
    /// Whether there are `scheduleChanges` that make the announcement
    /// unnecessary. Native apps from before the changes themselves were
    /// suggested open the schedule then; drop it once no served version
    /// predates `scheduleChanges`.
    pub suggest_schedule_change: bool,
}

/// Changes of the schedule, each ready to be saved as it is.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedScheduleChangesDto {
    /// In the order the lessons take place.
    pub lessons: Vec<SuggestedLessonChangeDto>,
    pub days_off: Vec<SaveDayOffDto>,
    pub short_days: Vec<SaveShortDaysDto>,
    /// Whether they say all there is to know, so that the announcement is not
    /// needed anymore. A changed lesson notifies those who have it; a day off
    /// or a short day does not, so these never take its place.
    pub replaces_announcement: bool,
}

/// What an announcement changes about one lesson in one week.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedLessonChangeDto {
    /// The lesson as scheduled, with the course the change is for if it is not
    /// for all of them.
    pub lesson: LessonDto,
    /// The day the lesson is on once it is changed.
    pub date: NaiveDate,
    /// None if the lesson takes place as scheduled after all, which takes
    /// `currentChangeId` back.
    pub change: Option<ScheduleSubDto>,
    /// The change the lesson already has that week, which `change` replaces.
    pub current_change_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MarkAnnouncementsReadDto {
    /// Clearing all sends every unread id at once.
    #[validate(length(min = 1, max = 500))]
    pub ids: Vec<Uuid>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn not_important_when_omitted() {
        let dto: CreateAnnouncementDto = serde_json::from_str(r#"{"content":"x"}"#).unwrap();
        assert!(!dto.important);
    }
}
