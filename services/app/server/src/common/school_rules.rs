//! What the school law says where a group's school is, for what the app would
//! otherwise take for granted because it is so in Berlin.
//!
//! A rule is only listed if a regulation names it and it holds for every
//! grade the group can be in. Where schools decide for themselves, where a
//! ministry merely advises, or where nothing was found, the region is left
//! out: the app tells students that this is how it is. All of it was read in
//! the regulations in December 2026.

use super::{
    group_type::{CourseType, GroupType},
    open_holidays::{HolidayRegion, is_within},
};
use serde::Serialize;
use utoipa::ToSchema;

/// How a group that limits its written exams counts where no law does.
const USUAL_EXAM_LIMIT: i16 = 1;

/// Where Olauda started. A group that has not said where it is gets what
/// holds there, as it does for its time zone.
const HOME: &str = "DE-BE";

/// The most written exams a student may write on one day; `None` where no law
/// limits them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
pub struct ExamsPerDay {
    /// For a single class, whatever its grade.
    pub regular: Option<i16>,
    /// For a year of the upper school that leads to the Abitur.
    pub abitur: Option<i16>,
}

impl ExamsPerDay {
    const UNLIMITED: Self = Self {
        regular: None,
        abitur: None,
    };

    const fn at_most(limit: i16) -> Self {
        Self {
            regular: Some(limit),
            abitur: Some(limit),
        }
    }

    const fn of(self, group_type: GroupType) -> Option<i16> {
        match group_type {
            GroupType::Regular => self.regular,
            GroupType::Abitur => self.abitur,
        }
    }
}

/// By country, or by the state or canton that has a rule of its own.
const EXAMS_PER_DAY: &[(&str, ExamsPerDay)] = &[
    // LBVO § 7 Abs. 7 lit. b
    ("AT", ExamsPerDay::at_most(1)),
    // Наредба № 11 от 2016 г., чл. 20, ал. 1, т. 1
    ("BG", ExamsPerDay::at_most(1)),
    // Постановление № 525 от 7 августа 2019 г., п. 67
    ("BY", ExamsPerDay::at_most(1)),
    // SGS 640.211 § 6 Abs. 5, SGS 640.213 § 6 Abs. 2. The other cantons leave
    // it to their schools, or give those of one level a rule of thumb.
    ("CH-BL", ExamsPerDay::at_most(2)),
    // In every state for all grades, but for the two below, though in some
    // with a "soll" or "in der Regel": NVO § 8 (BW), GSO § 22, RSO § 17 and
    // MSO § 12 (BY), Sek I-VO § 19 and VO-GO § 14 (BE),
    // VV-Leistungsbewertung Nr. 8 (BB), VOGSV § 28 (HE),
    // LeistBewVO § 5 and APVO § 16 (MV), RdErl. Schriftliche Arbeiten Nr. 4
    // (NI), BASS 12-63 Nr. 3 and APO-GOSt § 14 (NW), ÜSchO § 52 (RP), Erlass
    // zur Leistungsbewertung Nr. 3.4.1 and GOS-VO § 24 (SL), SOGYA § 27 and
    // SOOSA § 24a (SN), RdErl. Leistungsbewertung Nr. 4.1.2 (ST), Erlasse
    // Leistungsnachweise (SH), ThürSchulO §§ 58 and 74 (TH).
    ("DE", ExamsPerDay::at_most(1)),
    // Richtlinie 331.01 Nr. 3 ends with grade 10, and GyO-VO § 12 has none.
    (
        "DE-HB",
        ExamsPerDay {
            regular: Some(1),
            abitur: None,
        },
    ),
    // The Bildungspläne limit grades 5 to 10 by week and month, and only the
    // Studienstufe by day.
    (
        "DE-HH",
        ExamsPerDay {
            regular: None,
            abitur: Some(1),
        },
    ),
    // Pravilnik o vrednovanju učenika (NN 112/10, 82/19), čl. 8 st. 3
    ("HR", ExamsPerDay::at_most(1)),
    // RGD du 14 juillet 2005, art. 1er, point 5. In the last year, tests that
    // need no preparation of their own may come on top.
    ("LU", ExamsPerDay::at_most(1)),
    // MK noteikumi Nr. 747 and Nr. 416, the programmes' point 16.4
    ("LV", ExamsPerDay::at_most(2)),
    // Ordinul MEC nr. 2290/2025, pct. 20
    ("MD", ExamsPerDay::at_most(1)),
    // Правилници о оцењивању (10/2024), чл. 12 (basic) and чл. 15 (secondary)
    ("RS", ExamsPerDay::at_most(1)),
    // Pravilnik o ocenjevanju (80/25) čl. 10, (30/18) čl. 14
    ("SI", ExamsPerDay::at_most(1)),
    // Metodické pokyny č. 21/2011 čl. 4 and č. 22/2011 čl. 2
    ("SK", ExamsPerDay::at_most(1)),
];

/// Where the upper school leads to the Abitur in courses instead of classes.
const ABITUR: &[&str] = &["DE"];

/// What the two levels of the courses that lead to the Abitur are called.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum CourseLevels {
    /// Grundkurs (GK) and Leistungskurs (LK).
    Kurs,
    /// Basisfach and Leistungsfach.
    Fach,
    /// Grundlegendes (gA) and erhöhtes Anforderungsniveau (eA).
    Anforderungsniveau,
}

/// The states that call them neither Grundkurs nor Leistungskurs.
const COURSE_LEVELS: &[(&str, CourseLevels)] = &[
    // AGVO § 3 Abs. 1. Official forms abbreviate them to B and L at most.
    ("DE-BW", CourseLevels::Fach),
    // GSO § 19 Abs. 1. Only the one chosen subject is a Leistungsfach.
    ("DE-BY", CourseLevels::Anforderungsniveau),
    // APO-AH § 6
    ("DE-HH", CourseLevels::Anforderungsniveau),
    // VO-GO § 10 Abs. 2
    ("DE-NI", CourseLevels::Anforderungsniveau),
    // OAPVO § 6. Certificates mark the higher one with eA (NBl. 2/2026).
    ("DE-SH", CourseLevels::Anforderungsniveau),
    // Oberstufenverordnung § 12 Abs. 3
    ("DE-ST", CourseLevels::Anforderungsniveau),
    // ThürSchulO § 76 Abs. 2
    ("DE-TH", CourseLevels::Anforderungsniveau),
];

/// Where Zusatzkurse are a kind of course beside the two levels:
/// VO-GO § 20 Abs. 3 (BE), APO-GOSt § 11 Abs. 3 (NW).
const ZUSATZKURSE: &[&str] = &["DE-BE", "DE-NW"];

/// What the kinds of courses are called that lead to the Abitur.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CourseNames {
    pub levels: CourseLevels,
    /// Whether what is beside the two levels is a Zusatzkurs (ZK). Elsewhere
    /// such courses have no name in common.
    pub has_zusatzkurse: bool,
}

impl CourseNames {
    /// How the state writes a type of course in short, as the app shows it;
    /// none for what it has no name for.
    pub const fn short(self, course_type: CourseType) -> Option<&'static str> {
        match (course_type, self.levels) {
            (CourseType::Zk, _) if self.has_zusatzkurse => Some("ZK"),
            (CourseType::Zk, _) => None,
            (CourseType::Gk, CourseLevels::Kurs) => Some("GK"),
            (CourseType::Lk, CourseLevels::Kurs) => Some("LK"),
            (CourseType::Gk, CourseLevels::Fach) => Some("Basisfach"),
            (CourseType::Lk, CourseLevels::Fach) => Some("Leistungsfach"),
            (CourseType::Gk, CourseLevels::Anforderungsniveau) => Some("gA"),
            (CourseType::Lk, CourseLevels::Anforderungsniveau) => Some("eA"),
        }
    }
}

/// What the school law of a region says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SchoolRules {
    /// Whether the upper school leads to the Abitur, in courses that take the
    /// place of the classes.
    pub has_abitur: bool,
    pub course_names: CourseNames,
    pub exams_per_day: ExamsPerDay,
}

impl SchoolRules {
    pub fn of(region: Option<&HolidayRegion>) -> Self {
        Self::at(region.map(HolidayRegion::place))
    }

    /// For the code of a country or of a place in it, such as `DE-BE`.
    pub fn at(place: Option<&str>) -> Self {
        let place = place.unwrap_or(HOME);
        Self {
            has_abitur: ABITUR.iter().any(|area| is_within(place, area)),
            course_names: CourseNames {
                levels: COURSE_LEVELS
                    .iter()
                    .find(|(area, _)| is_within(place, area))
                    .map_or(CourseLevels::Kurs, |(_, levels)| *levels),
                has_zusatzkurse: ZUSATZKURSE.iter().any(|area| is_within(place, area)),
            },
            // What a state has of its own goes ahead of its country's.
            exams_per_day: EXAMS_PER_DAY
                .iter()
                .filter(|(area, _)| is_within(place, area))
                .max_by_key(|(area, _)| area.len())
                .map_or(ExamsPerDay::UNLIMITED, |(_, limits)| *limits),
        }
    }

    /// How many written exams a day a group holds its students to, if it
    /// limits them: as it chose, or as the law says while it never did.
    pub fn exam_limit(&self, group_type: GroupType, limits_exams: Option<bool>) -> Option<i16> {
        let by_law = self.exams_per_day.of(group_type);
        match limits_exams {
            None => by_law,
            Some(true) => by_law.or(Some(USUAL_EXAM_LIMIT)),
            Some(false) => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn limit_at(place: &str, group_type: GroupType) -> Option<i16> {
        SchoolRules::at(Some(place)).exam_limit(group_type, None)
    }

    #[test]
    fn a_state_with_a_rule_of_its_own_goes_ahead_of_its_country() {
        use GroupType::{Abitur, Regular};

        assert_eq!(limit_at("DE", Regular), Some(1));
        assert_eq!(limit_at("DE-BY-AU", Regular), Some(1));
        assert_eq!(limit_at("DE-HH", Regular), None);
        assert_eq!(limit_at("DE-HH", Abitur), Some(1));
        assert_eq!(limit_at("DE-HB", Regular), Some(1));
        assert_eq!(limit_at("DE-HB", Abitur), None);
        assert_eq!(limit_at("CH-BL-AR", Regular), Some(2));
        assert_eq!(limit_at("CH-BS", Regular), None);
        assert_eq!(limit_at("CH", Regular), None);
    }

    #[test]
    fn a_region_without_a_known_rule_has_none() {
        for place in ["FR", "PL", "NL-NH", "XX"] {
            assert_eq!(limit_at(place, GroupType::Regular), None);
            assert!(!SchoolRules::at(Some(place)).has_abitur);
        }
    }

    #[test]
    fn courses_go_by_the_names_of_their_state() {
        let names = |place| SchoolRules::at(Some(place)).course_names;

        assert_eq!(names("DE-HE").short(CourseType::Lk), Some("LK"));
        assert_eq!(names("DE-BW").short(CourseType::Lk), Some("Leistungsfach"));
        assert_eq!(names("DE-BY-AU").short(CourseType::Gk), Some("gA"));
        for place in ["DE-BE", "DE-NW"] {
            assert_eq!(names(place).short(CourseType::Zk), Some("ZK"));
        }
        // Which state it is matters, so a country alone claims nothing.
        for place in ["DE", "DE-BB", "DE-NI"] {
            assert_eq!(names(place).short(CourseType::Zk), None);
        }
    }

    #[test]
    fn a_group_that_never_said_where_it_is_gets_what_holds_in_berlin() {
        assert_eq!(SchoolRules::of(None), SchoolRules::at(Some("DE-BE")));
    }

    #[test]
    fn what_a_group_chose_goes_ahead_of_the_law() {
        let limit = |place, chosen| {
            SchoolRules::at(Some(place)).exam_limit(GroupType::Regular, Some(chosen))
        };

        assert_eq!(limit("DE-BE", false), None);
        assert_eq!(limit("FR", true), Some(1));
        assert_eq!(limit("LV", true), Some(2));
    }
}
