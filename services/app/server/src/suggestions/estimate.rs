//! How likely a lesson gave homework. Each piece of evidence moves the odds:
//! what the lesson's course usually does, a real exam due in the lesson, and
//! each member's answer, weighed by how far that member can be trusted. A
//! course stands in for its teacher.

use super::dto::KnownHomework;
use crate::common::role::MemberRole;

/// How many of a course's last settled lessons tell what it usually does.
pub const COURSE_RECORD_LESSONS: i64 = 12;

/// How sure the estimate has to be for an answer to count as clear.
const CLEAR_CERTAINTY: f64 = 0.9;

/// A written or practical exam usually fills the lesson, so the odds that it
/// gave homework, or that any is due in it, drop to this share.
const EXAM_ODDS_FACTOR: f64 = 0.15;

/// How often an answer is taken to be right before its member has a record.
const BASE_RELIABILITY: f64 = 0.8;
/// The record is blended with this many answers at the base reliability, so a
/// few lucky or unlucky answers barely move it.
const RECORD_BLEND_ANSWERS: f64 = 10.0;
/// However good or bad a record, no member counts far more than another.
const MIN_RELIABILITY: f64 = 0.7;
const MAX_RELIABILITY: f64 = 0.88;
/// The share of the remaining doubt a moderator, admin or owner is spared:
/// the group chose them to look after its tasks.
const ROLE_TRUST: f64 = 0.25;

/// The last settled lessons of a course, the ones with an exam left out.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct CourseRecord {
    pub homework: u32,
    pub none: u32,
}

/// How a member's answers compare with what their lessons turned out to give.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct AnswerRecord {
    pub matched: u32,
    pub settled: u32,
}

#[derive(Debug, Clone, Copy)]
pub struct Answer {
    pub has_homework: bool,
    /// `None` for someone who left the group since.
    pub role: Option<MemberRole>,
    pub record: AnswerRecord,
}

#[derive(Debug, Clone, Copy)]
pub struct Evidence<'a> {
    pub course: CourseRecord,
    /// In the lesson, or in the one its homework would be due in.
    pub exam_due: bool,
    pub answers: &'a [Answer],
}

/// What a lesson turned out to give, as it is stored.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    Homework,
    NoHomework,
}

impl Outcome {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Homework => "homework",
            Self::NoHomework => "none",
        }
    }
}

/// How often the member's answers are taken to be right.
pub fn reliability(role: Option<MemberRole>, record: AnswerRecord) -> f64 {
    let blended = (f64::from(record.matched) + RECORD_BLEND_ANSWERS * BASE_RELIABILITY)
        / (f64::from(record.settled) + RECORD_BLEND_ANSWERS);
    let reliability = blended.clamp(MIN_RELIABILITY, MAX_RELIABILITY);
    match role {
        Some(MemberRole::Owner | MemberRole::Admin | MemberRole::Moderator) => {
            reliability + (1.0 - reliability) * ROLE_TRUST
        }
        Some(MemberRole::User) | None => reliability,
    }
}

pub fn homework_probability(evidence: &Evidence) -> f64 {
    // A course without a record starts even: one lesson of each kind.
    let course =
        (f64::from(evidence.course.homework) + 1.0) / (f64::from(evidence.course.none) + 1.0);
    let exam = if evidence.exam_due {
        EXAM_ODDS_FACTOR
    } else {
        1.0
    };
    let answers: f64 = evidence
        .answers
        .iter()
        .map(|answer| {
            let reliability = reliability(answer.role, answer.record);
            let weight = (reliability / (1.0 - reliability)).ln();
            if answer.has_homework { weight } else { -weight }
        })
        .sum();
    let log_odds = course.ln() + exam.ln() + answers;
    1.0 / (1.0 + (-log_odds).exp())
}

fn clear_outcome(probability: f64) -> Option<Outcome> {
    if probability >= CLEAR_CERTAINTY {
        Some(Outcome::Homework)
    } else if probability <= 1.0 - CLEAR_CERTAINTY {
        Some(Outcome::NoHomework)
    } else {
        None
    }
}

/// Members are asked until homework was added for the lesson or it clearly
/// gave none. A lesson that clearly gave homework nobody added yet is still
/// asked about, so someone adds it.
pub fn worth_asking(homework_added: bool, evidence: &Evidence) -> bool {
    !homework_added && clear_outcome(homework_probability(evidence)) != Some(Outcome::NoHomework)
}

/// What a member can be told before the course meets again. While that is not
/// clear, their own answer stands for them: whoever knows of homework can add
/// it, but there is none only as long as nobody says otherwise.
pub fn known_homework(
    homework_added: bool,
    evidence: &Evidence,
    own_answer: Option<bool>,
) -> KnownHomework {
    if homework_added {
        return KnownHomework::Settled;
    }
    match clear_outcome(homework_probability(evidence)) {
        Some(Outcome::Homework) => KnownHomework::Missing,
        Some(Outcome::NoHomework) => KnownHomework::Settled,
        None => match own_answer {
            Some(true) => KnownHomework::Missing,
            Some(false) if evidence.answers.iter().all(|answer| !answer.has_homework) => {
                KnownHomework::Settled
            }
            _ => KnownHomework::Unsure,
        },
    }
}

/// What the lesson turned out to give, once it is over; `None` when that
/// stayed unclear. The course's record alone tells nothing new about the
/// lesson, and counting it would only repeat the record.
pub fn settled_outcome(homework_added: bool, evidence: &Evidence) -> Option<Outcome> {
    if homework_added {
        return Some(Outcome::Homework);
    }
    if evidence.answers.is_empty() {
        return None;
    }
    clear_outcome(homework_probability(evidence))
}

#[cfg(test)]
mod tests {
    use super::*;

    const NEW_MEMBER: AnswerRecord = AnswerRecord {
        matched: 0,
        settled: 0,
    };

    fn answer(has_homework: bool) -> Answer {
        Answer {
            has_homework,
            role: Some(MemberRole::User),
            record: NEW_MEMBER,
        }
    }

    fn evidence(course: CourseRecord, answers: &[Answer]) -> Evidence<'_> {
        Evidence {
            course,
            exam_due: false,
            answers,
        }
    }

    const NO_RECORD: CourseRecord = CourseRecord {
        homework: 0,
        none: 0,
    };

    #[test]
    fn a_course_without_a_record_starts_even() {
        let unknown = evidence(NO_RECORD, &[]);
        assert!((homework_probability(&unknown) - 0.5).abs() < 1e-9);
        assert!(worth_asking(false, &unknown));
    }

    #[test]
    fn one_answer_is_not_enough_for_an_unknown_course() {
        for has_homework in [true, false] {
            let answers = [answer(has_homework)];
            assert!(worth_asking(false, &evidence(NO_RECORD, &answers)));
            assert_eq!(settled_outcome(false, &evidence(NO_RECORD, &answers)), None);
        }
    }

    #[test]
    fn two_matching_answers_settle_an_unknown_course() {
        let no = [answer(false), answer(false)];
        assert!(!worth_asking(false, &evidence(NO_RECORD, &no)));
        assert_eq!(
            settled_outcome(false, &evidence(NO_RECORD, &no)),
            Some(Outcome::NoHomework)
        );

        let yes = [answer(true), answer(true)];
        assert_eq!(
            settled_outcome(false, &evidence(NO_RECORD, &yes)),
            Some(Outcome::Homework)
        );
    }

    #[test]
    fn homework_nobody_added_yet_is_still_asked_about() {
        let yes = [answer(true), answer(true), answer(true)];
        assert!(worth_asking(false, &evidence(NO_RECORD, &yes)));
    }

    #[test]
    fn members_are_told_only_what_is_clear() {
        let known = |answers: &[Answer], own_answer| {
            known_homework(false, &evidence(NO_RECORD, answers), own_answer)
        };
        let (yes, no) = (answer(true), answer(false));

        assert_eq!(known(&[], None), KnownHomework::Unsure);
        assert_eq!(known(&[no], None), KnownHomework::Unsure);
        assert_eq!(known(&[no, no], None), KnownHomework::Settled);
        assert_eq!(known(&[yes, yes], None), KnownHomework::Missing);
        assert_eq!(known(&[yes, no], None), KnownHomework::Unsure);
    }

    #[test]
    fn a_members_own_answer_stands_until_the_others_say_otherwise() {
        let known = |answers: &[Answer], own_answer| {
            known_homework(false, &evidence(NO_RECORD, answers), Some(own_answer))
        };
        let (yes, no) = (answer(true), answer(false));

        assert_eq!(known(&[no], false), KnownHomework::Settled);
        assert_eq!(known(&[no, yes], false), KnownHomework::Unsure);
        assert_eq!(
            known(&[no, yes, yes, yes, yes], false),
            KnownHomework::Missing
        );

        assert_eq!(known(&[yes], true), KnownHomework::Missing);
        // They can still add what they know of.
        assert_eq!(known(&[yes, no], true), KnownHomework::Missing);
        assert_eq!(known(&[yes, no, no, no, no], true), KnownHomework::Settled);
    }

    #[test]
    fn homework_for_a_lesson_with_an_exam_takes_someone_who_knows_of_it() {
        let always = CourseRecord {
            homework: 12,
            none: 0,
        };
        let known = |exam_due, answers: &[Answer], own_answer| {
            let evidence = Evidence {
                exam_due,
                ..evidence(always, answers)
            };
            known_homework(false, &evidence, own_answer)
        };
        let yes = answer(true);

        assert_eq!(known(false, &[], None), KnownHomework::Missing);
        assert_eq!(known(true, &[], None), KnownHomework::Unsure);
        assert_eq!(known(true, &[yes, yes], None), KnownHomework::Missing);
        assert_eq!(known(true, &[yes], Some(true)), KnownHomework::Missing);
    }

    #[test]
    fn added_homework_leaves_nothing_to_tell() {
        let yes = [answer(true), answer(true)];
        assert_eq!(
            known_homework(true, &evidence(NO_RECORD, &yes), None),
            KnownHomework::Settled
        );
    }

    #[test]
    fn added_homework_settles_the_lesson_whatever_the_answers() {
        let no = [answer(false), answer(false), answer(false)];
        assert!(!worth_asking(true, &evidence(NO_RECORD, &no)));
        assert_eq!(
            settled_outcome(true, &evidence(NO_RECORD, &no)),
            Some(Outcome::Homework)
        );
    }

    #[test]
    fn contradicting_answers_leave_the_lesson_open() {
        let split = [answer(true), answer(false)];
        assert!(worth_asking(false, &evidence(NO_RECORD, &split)));
        assert_eq!(settled_outcome(false, &evidence(NO_RECORD, &split)), None);
    }

    #[test]
    fn a_course_that_never_gives_homework_is_no_longer_asked_about() {
        let never = CourseRecord {
            homework: 0,
            none: 12,
        };
        assert!(!worth_asking(false, &evidence(never, &[])));
        // Its record alone settles nothing, so it cannot keep itself going.
        assert_eq!(settled_outcome(false, &evidence(never, &[])), None);
    }

    #[test]
    fn a_course_that_rarely_gives_homework_needs_a_single_answer() {
        let rarely = CourseRecord {
            homework: 1,
            none: 8,
        };
        assert!(worth_asking(false, &evidence(rarely, &[])));
        assert_eq!(
            settled_outcome(false, &evidence(rarely, &[answer(false)])),
            Some(Outcome::NoHomework)
        );
        // A surprising answer keeps the question open instead of settling it.
        assert!(worth_asking(false, &evidence(rarely, &[answer(true)])));
    }

    #[test]
    fn a_course_that_usually_gives_homework_settles_on_one_yes() {
        let usually = CourseRecord {
            homework: 9,
            none: 1,
        };
        assert_eq!(
            settled_outcome(false, &evidence(usually, &[answer(true)])),
            Some(Outcome::Homework)
        );
    }

    #[test]
    fn a_real_exam_leans_strongly_toward_no_homework() {
        let exam = Evidence {
            course: NO_RECORD,
            exam_due: true,
            answers: &[],
        };
        let probability = homework_probability(&exam);
        assert!(probability < 0.2 && probability > 0.1);
        assert!(worth_asking(false, &exam));

        let one_no = [answer(false)];
        assert_eq!(
            settled_outcome(
                false,
                &Evidence {
                    answers: &one_no,
                    ..exam
                }
            ),
            Some(Outcome::NoHomework)
        );
    }

    #[test]
    fn a_member_without_a_record_is_trusted_like_everyone() {
        assert!((reliability(Some(MemberRole::User), NEW_MEMBER) - BASE_RELIABILITY).abs() < 1e-9);
    }

    #[test]
    fn a_record_moves_the_trust_only_within_bounds() {
        let always_right = AnswerRecord {
            matched: 200,
            settled: 200,
        };
        let always_wrong = AnswerRecord {
            matched: 0,
            settled: 200,
        };
        let few_right = AnswerRecord {
            matched: 3,
            settled: 3,
        };

        assert!((reliability(None, always_right) - MAX_RELIABILITY).abs() < 1e-9);
        assert!((reliability(None, always_wrong) - MIN_RELIABILITY).abs() < 1e-9);
        let after_few = reliability(None, few_right);
        assert!(after_few > BASE_RELIABILITY && after_few < 0.85);
    }

    #[test]
    fn moderators_admins_and_owners_are_trusted_a_little_more() {
        let member = reliability(Some(MemberRole::User), NEW_MEMBER);
        for role in [MemberRole::Moderator, MemberRole::Admin, MemberRole::Owner] {
            let trusted = reliability(Some(role), NEW_MEMBER);
            assert!(trusted > member && trusted < 0.9);
        }
    }

    #[test]
    fn a_trusted_answer_outweighs_a_distrusted_one() {
        let trusted = Answer {
            has_homework: true,
            role: Some(MemberRole::Moderator),
            record: AnswerRecord {
                matched: 30,
                settled: 30,
            },
        };
        let distrusted = Answer {
            has_homework: false,
            role: Some(MemberRole::User),
            record: AnswerRecord {
                matched: 5,
                settled: 30,
            },
        };
        let answers = [trusted, distrusted];
        assert!(homework_probability(&evidence(NO_RECORD, &answers)) > 0.6);
    }

    #[test]
    fn outcomes_keep_their_stored_names() {
        assert_eq!(Outcome::Homework.as_str(), "homework");
        assert_eq!(Outcome::NoHomework.as_str(), "none");
    }
}
