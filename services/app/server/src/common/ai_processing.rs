//! Whether Google Gemini may process what a member adds to a group. The group
//! decides whether it is used at all, and each member decides for themselves.

use crate::error::{AppError, AppResult, ErrorCode};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiProcessing {
    Allowed,
    /// The group uses it, but the member has not allowed it for what they add.
    MemberDeclined,
    /// The group does without it, whatever the member allows.
    GroupOff,
}

/// How an upload is checked before it is stored.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UploadScreening {
    Gemini,
    None,
}

impl AiProcessing {
    pub const fn of(group_uses_it: bool, member_allows_it: bool) -> Self {
        match (group_uses_it, member_allows_it) {
            (false, _) => Self::GroupOff,
            (true, false) => Self::MemberDeclined,
            (true, true) => Self::Allowed,
        }
    }

    pub const fn is_allowed(self) -> bool {
        matches!(self, Self::Allowed)
    }

    /// Refuses a feature that Gemini performs. A group without it answers like
    /// a server without Gemini, which every version of the apps already meets
    /// by falling back to plain uploads instead of asking for permission.
    pub fn require(self) -> AppResult<()> {
        match self {
            Self::Allowed => Ok(()),
            Self::MemberDeclined => Err(AppError::AiProcessingNotAllowed),
            Self::GroupOff => Err(AppError::Upstream {
                code: ErrorCode::GeminiNotConfigured,
                message: "AI processing is turned off in this group.",
            }),
        }
    }

    /// Uploads to a group that uses Gemini are always screened by it, so a
    /// member who has not allowed that cannot upload there.
    pub fn upload_screening(self) -> AppResult<UploadScreening> {
        match self {
            Self::Allowed => Ok(UploadScreening::Gemini),
            Self::MemberDeclined => Err(AppError::AiProcessingNotAllowed),
            Self::GroupOff => Ok(UploadScreening::None),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_group_decides_before_the_member() {
        assert_eq!(AiProcessing::of(false, true), AiProcessing::GroupOff);
        assert_eq!(AiProcessing::of(false, false), AiProcessing::GroupOff);
        assert_eq!(AiProcessing::of(true, false), AiProcessing::MemberDeclined);
        assert_eq!(AiProcessing::of(true, true), AiProcessing::Allowed);
    }

    #[test]
    fn a_group_without_it_takes_uploads_unscreened() {
        assert_eq!(
            AiProcessing::GroupOff.upload_screening().ok(),
            Some(UploadScreening::None)
        );
        assert_eq!(
            AiProcessing::Allowed.upload_screening().ok(),
            Some(UploadScreening::Gemini)
        );
    }

    #[test]
    fn a_member_who_declined_is_asked_only_where_the_group_uses_it() {
        assert!(matches!(
            AiProcessing::MemberDeclined.upload_screening(),
            Err(AppError::AiProcessingNotAllowed)
        ));
        assert!(matches!(
            AiProcessing::MemberDeclined.require(),
            Err(AppError::AiProcessingNotAllowed)
        ));
        assert!(matches!(
            AiProcessing::GroupOff.require(),
            Err(AppError::Upstream { .. })
        ));
    }
}
