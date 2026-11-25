use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum ItemType {
    Assignment,
    Exam,
}

impl ItemType {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Assignment => "assignment",
            Self::Exam => "exam",
        }
    }

    pub const ALL: [Self; 2] = [Self::Assignment, Self::Exam];

    pub const fn attachment_quota(self) -> AttachmentQuota {
        match self {
            Self::Assignment => AttachmentQuota {
                per_uploader: 8,
                total: 12,
            },
            Self::Exam => AttachmentQuota {
                per_uploader: 12,
                total: 18,
            },
        }
    }
}

/// Optional sub-category of a task. Every tag belongs to exactly one [`ItemType`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum ItemTag {
    Homework,
    Dalton,
    Project,
    Submission,
    Preparation,
    WrittenExam,
    Test,
    OralExam,
    Presentation,
    PracticalExam,
}

impl ItemTag {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Homework => "homework",
            Self::Dalton => "dalton",
            Self::Project => "project",
            Self::Submission => "submission",
            Self::Preparation => "preparation",
            Self::WrittenExam => "written_exam",
            Self::Test => "test",
            Self::OralExam => "oral_exam",
            Self::Presentation => "presentation",
            Self::PracticalExam => "practical_exam",
        }
    }

    pub const fn item_type(self) -> ItemType {
        match self {
            Self::Homework
            | Self::Dalton
            | Self::Project
            | Self::Submission
            | Self::Preparation => ItemType::Assignment,
            Self::WrittenExam
            | Self::Test
            | Self::OralExam
            | Self::Presentation
            | Self::PracticalExam => ItemType::Exam,
        }
    }

    pub fn ensure_valid_for(self, item_type: ItemType) -> AppResult<()> {
        if self.item_type() != item_type {
            return Err(AppError::bad_request(
                "This tag does not belong to this task type.",
            ));
        }
        Ok(())
    }
}

/// How many files a task may hold. The per-uploader share keeps a single
/// member from filling the whole task, so others can still add theirs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentQuota {
    pub per_uploader: usize,
    pub total: usize,
}

impl AttachmentQuota {
    /// `own` and `total` count the files the task already holds.
    pub fn ensure_room_for(self, adding: usize, own: usize, total: usize) -> AppResult<()> {
        if own + adding > self.per_uploader {
            return Err(AppError::bad_request(format!(
                "Maximum of {} files per member and task reached.",
                self.per_uploader
            )));
        }
        if total + adding > self.total {
            return Err(AppError::bad_request(format!(
                "Maximum of {} files per task reached.",
                self.total
            )));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ASSIGNMENT: AttachmentQuota = ItemType::Assignment.attachment_quota();
    const EXAM: AttachmentQuota = ItemType::Exam.attachment_quota();

    #[test]
    fn quotas_match_the_item_type() {
        assert_eq!((ASSIGNMENT.per_uploader, ASSIGNMENT.total), (8, 12));
        assert_eq!((EXAM.per_uploader, EXAM.total), (12, 18));
    }

    #[test]
    fn accepts_a_batch_that_exactly_fills_the_quota() {
        assert!(ASSIGNMENT.ensure_room_for(8, 0, 0).is_ok());
        assert!(ASSIGNMENT.ensure_room_for(4, 0, 8).is_ok());
        assert!(EXAM.ensure_room_for(12, 0, 6).is_ok());
    }

    #[test]
    fn rejects_exceeding_the_per_uploader_share() {
        assert!(ASSIGNMENT.ensure_room_for(9, 0, 0).is_err());
        assert!(ASSIGNMENT.ensure_room_for(1, 8, 8).is_err());
        assert!(EXAM.ensure_room_for(13, 0, 0).is_err());
    }

    #[test]
    fn rejects_exceeding_the_task_total_even_within_own_share() {
        assert!(ASSIGNMENT.ensure_room_for(1, 0, 12).is_err());
        assert!(ASSIGNMENT.ensure_room_for(5, 0, 8).is_err());
        assert!(EXAM.ensure_room_for(7, 0, 12).is_err());
    }

    #[test]
    fn tags_only_validate_for_their_own_type_and_match_serde() {
        let assignment_tags = [
            ItemTag::Homework,
            ItemTag::Dalton,
            ItemTag::Project,
            ItemTag::Submission,
            ItemTag::Preparation,
        ];
        let exam_tags = [
            ItemTag::WrittenExam,
            ItemTag::Test,
            ItemTag::OralExam,
            ItemTag::Presentation,
            ItemTag::PracticalExam,
        ];

        for tag in assignment_tags {
            assert!(tag.ensure_valid_for(ItemType::Assignment).is_ok());
            assert!(tag.ensure_valid_for(ItemType::Exam).is_err());
            assert_eq!(serde_json::to_value(tag).unwrap(), tag.as_str());
        }
        for tag in exam_tags {
            assert!(tag.ensure_valid_for(ItemType::Exam).is_ok());
            assert!(tag.ensure_valid_for(ItemType::Assignment).is_err());
            assert_eq!(serde_json::to_value(tag).unwrap(), tag.as_str());
        }
    }
}
