use super::group_type::GroupType;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

const CHOICES: [i32; 3] = [90, 365, 730];

/// How many days a group keeps its tasks and schedule changes after their
/// day: 90, 365 or 730.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(try_from = "i32", into = "i32")]
pub struct KeptDays(i32);

impl KeptDays {
    /// Only the finals of the upper school reach back further than a year.
    pub fn suits(self, group_type: GroupType) -> bool {
        group_type == GroupType::Abitur || self.0 <= 365
    }
}

impl TryFrom<i32> for KeptDays {
    type Error = &'static str;

    fn try_from(days: i32) -> Result<Self, Self::Error> {
        if CHOICES.contains(&days) {
            Ok(Self(days))
        } else {
            Err("A group keeps its tasks for 90, 365 or 730 days.")
        }
    }
}

impl From<KeptDays> for i32 {
    fn from(days: KeptDays) -> Self {
        days.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_upper_school_keeps_tasks_for_two_years() {
        let suits = |days, group_type| KeptDays::try_from(days).unwrap().suits(group_type);

        assert!(suits(365, GroupType::Regular));
        assert!(!suits(730, GroupType::Regular));
        assert!(suits(90, GroupType::Abitur));
        assert!(suits(730, GroupType::Abitur));
    }

    #[test]
    fn other_periods_are_no_choice() {
        assert!(KeptDays::try_from(30).is_err());
        assert!(KeptDays::try_from(36_500).is_err());
    }
}
