//! Whether a new written exam (Klausur) would give some student more of them
//! on one day than their group allows, which is most likely a mistake in one
//! of the dates.
//!
//! A student takes one course per subject and attends every lesson of what
//! they take, so two exams cannot meet in one student when every way of
//! taking the one clashes in the weekly schedule with every way of taking the
//! other, as courses of the same block do.

use crate::{
    common::{group_type::GroupType, school_rules::SchoolRules, school_week::AbWeek},
    error::AppResult,
    items::subject::ResolvedSubject,
};
use chrono::{DateTime, Utc};
use sqlx::PgConnection;
use std::collections::HashMap;
use uuid::Uuid;

/// Makes the group's other new written exams wait until this transaction ends,
/// since two at once would each see room for themselves on the day.
pub async fn lock_exams(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<()> {
    sqlx::query!(
        r#"SELECT 1 AS "locked!"
           FROM pg_advisory_xact_lock(hashtextextended('exams:' || $1::uuid, 0))"#,
        tenant_id
    )
    .fetch_one(db)
    .await?;
    Ok(())
}

/// The written exams that already fill the day for some student who could
/// have to write the new one as well; none while there is room for it. Exams
/// of the very same subject are the duplicate check's.
pub async fn find_conflicts(
    db: &mut PgConnection,
    tenant_id: Uuid,
    subject: &ResolvedSubject,
    due_date: DateTime<Utc>,
) -> AppResult<Vec<Uuid>> {
    let same_day = sqlx::query!(
        r#"SELECT i.id, i.subject_id, i.course_id FROM items i
           JOIN groups g ON g.id = i.tenant_id
           WHERE i.tenant_id = $1
             AND i.visible_to IS NULL
             AND i.type = 'written_exam'
             AND (i.due_date AT TIME ZONE g.time_zone)::date = ($2 AT TIME ZONE g.time_zone)::date
             AND NOT (i.subject_id IS NOT DISTINCT FROM $3
                      AND i.course_id IS NOT DISTINCT FROM $4
                      AND lower(i.custom_subject) IS NOT DISTINCT FROM lower($5))
           ORDER BY i.created_at"#,
        tenant_id,
        due_date,
        subject.subject_id(),
        subject.course_id(),
        subject.custom_name()
    )
    .fetch_all(&mut *db)
    .await?;
    if same_day.is_empty() {
        return Ok(Vec::new());
    }
    let Some(limit) = exam_limit(&mut *db, tenant_id).await? else {
        return Ok(Vec::new());
    };

    let timetable = timetable_on(db, tenant_id, due_date).await?;
    let new_exam = ExamAudience::new(subject.subject_id(), subject.course_id());
    let others: Vec<(Uuid, ExamAudience)> = same_day
        .into_iter()
        .map(|exam| (exam.id, ExamAudience::new(exam.subject_id, exam.course_id)))
        .collect();
    Ok(timetable
        .exams_beside(&[new_exam], &others, limit)
        .unwrap_or_default())
}

/// How many written exams the group allows a student on one day, if it limits
/// them.
async fn exam_limit(db: &mut PgConnection, tenant_id: Uuid) -> AppResult<Option<usize>> {
    let group = sqlx::query!(
        r#"SELECT group_type AS "group_type: GroupType", limits_exams,
                  COALESCE(holiday_subdivision, holiday_country) AS place
           FROM groups WHERE id = $1"#,
        tenant_id
    )
    .fetch_one(db)
    .await?;
    Ok(SchoolRules::at(group.place.as_deref())
        .exam_limit(group.group_type, group.limits_exams)
        .and_then(|limit| usize::try_from(limit).ok()))
}

async fn timetable_on(
    db: &mut PgConnection,
    tenant_id: Uuid,
    due_date: DateTime<Utc>,
) -> AppResult<GroupTimetable> {
    let lessons = sqlx::query_as!(
        WeeklyLesson,
        r#"SELECT l.day, tl.slot, tl.duration, l.subject_id, l.course_id,
                  CASE WHEN t.has_ab_weeks THEN tl.ab_week END AS "ab_week: AbWeek"
           FROM groups g
           JOIN timetables t
               ON t.id = timetable_on(g.id, ($2 AT TIME ZONE g.time_zone)::date)
           JOIN timetable_lessons tl ON tl.timetable_id = t.id
           JOIN lessons l ON l.id = tl.lesson_id
           WHERE g.id = $1 AND l.subject_id IS NOT NULL"#,
        tenant_id,
        due_date
    )
    .fetch_all(&mut *db)
    .await?;
    let courses = sqlx::query!(
        r#"SELECT id, subject_id FROM courses WHERE tenant_id = $1"#,
        tenant_id
    )
    .fetch_all(db)
    .await?;
    Ok(GroupTimetable::new(
        lessons,
        courses
            .into_iter()
            .map(|course| (course.id, course.subject_id)),
    ))
}

/// Who writes an exam: a group subject's members, or those of one of its
/// courses. A subject typed in by hand has no known members.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ExamAudience {
    Subject { subject_id: Uuid },
    Course { subject_id: Uuid, course_id: Uuid },
    Unknown,
}

impl ExamAudience {
    fn new(subject_id: Option<Uuid>, course_id: Option<Uuid>) -> Self {
        match (subject_id, course_id) {
            (Some(subject_id), Some(course_id)) => Self::Course {
                subject_id,
                course_id,
            },
            (Some(subject_id), None) => Self::Subject { subject_id },
            (None, _) => Self::Unknown,
        }
    }
}

/// A lesson of the regular weekly schedule.
#[derive(Debug, Clone, Copy)]
struct WeeklyLesson {
    day: i32,
    slot: i32,
    duration: i32,
    subject_id: Option<Uuid>,
    course_id: Option<Uuid>,
    /// Set when it takes place only in A or only in B weeks.
    ab_week: Option<AbWeek>,
}

impl WeeklyLesson {
    fn overlaps(&self, other: &Self) -> bool {
        self.day == other.day
            && self.slot < other.slot + other.duration
            && other.slot < self.slot + self.duration
            && self.shares_a_week_with(other)
    }

    fn shares_a_week_with(&self, other: &Self) -> bool {
        self.ab_week.is_none() || other.ab_week.is_none() || self.ab_week == other.ab_week
    }
}

/// The group's weekly schedule and courses, as far as they tell who can take
/// what together.
struct GroupTimetable {
    lessons: Vec<WeeklyLesson>,
    courses_by_subject: HashMap<Uuid, Vec<Uuid>>,
}

impl GroupTimetable {
    fn new(lessons: Vec<WeeklyLesson>, courses: impl IntoIterator<Item = (Uuid, Uuid)>) -> Self {
        let mut courses_by_subject: HashMap<Uuid, Vec<Uuid>> = HashMap::new();
        for (course_id, subject_id) in courses {
            courses_by_subject
                .entry(subject_id)
                .or_default()
                .push(course_id);
        }
        Self {
            lessons,
            courses_by_subject,
        }
    }

    /// The first `count` of the others that some student could have to write
    /// besides all of `exams`.
    fn exams_beside(
        &self,
        exams: &[ExamAudience],
        others: &[(Uuid, ExamAudience)],
        count: usize,
    ) -> Option<Vec<Uuid>> {
        if count == 0 {
            return Some(Vec::new());
        }
        others
            .iter()
            .enumerate()
            .find_map(|(position, &(id, other))| {
                let exams = [exams, &[other]].concat();
                if !self.can_share_a_student(&exams) {
                    return None;
                }
                let more = self.exams_beside(&exams, &others[position + 1..], count - 1)?;
                Some([vec![id], more].concat())
            })
    }

    /// Whether some student could have to write all of the exams.
    fn can_share_a_student(&self, exams: &[ExamAudience]) -> bool {
        self.can_be_taken_beside(&[], exams)
    }

    /// Whether a student enrolled in all of `taken` could have to write all of
    /// the exams as well.
    fn can_be_taken_beside(&self, taken: &[Enrollment], exams: &[ExamAudience]) -> bool {
        let Some((exam, others)) = exams.split_first() else {
            return true;
        };
        let Some(ways) = self.ways_of_taking(*exam) else {
            return self.can_be_taken_beside(taken, others);
        };
        ways.into_iter().any(|way| {
            taken.iter().all(|&own| self.can_take_both(own, way))
                && self.can_be_taken_beside(&[taken, &[way]].concat(), others)
        })
    }

    /// Each way a student can belong to the audience; `None` when unknown.
    fn ways_of_taking(&self, audience: ExamAudience) -> Option<Vec<Enrollment>> {
        match audience {
            ExamAudience::Course {
                subject_id,
                course_id,
            } => Some(vec![Enrollment {
                subject_id,
                course_id: Some(course_id),
            }]),
            ExamAudience::Subject { subject_id } => {
                let courses = self.courses_by_subject.get(&subject_id);
                Some(match courses {
                    Some(courses) if !courses.is_empty() => courses
                        .iter()
                        .map(|&course_id| Enrollment {
                            subject_id,
                            course_id: Some(course_id),
                        })
                        .collect(),
                    _ => vec![Enrollment {
                        subject_id,
                        course_id: None,
                    }],
                })
            }
            ExamAudience::Unknown => None,
        }
    }

    fn can_take_both(&self, a: Enrollment, b: Enrollment) -> bool {
        if a.subject_id == b.subject_id {
            // One course per subject: two different ones never meet.
            return a.course_id.is_none() || b.course_id.is_none() || a.course_id == b.course_id;
        }
        !self.lessons_of(a).any(|a_lesson| {
            self.lessons_of(b)
                .any(|b_lesson| a_lesson.overlaps(b_lesson))
        })
    }

    /// The lessons everyone enrolled this way attends: the course's own and
    /// those of the whole subject.
    fn lessons_of(&self, enrollment: Enrollment) -> impl Iterator<Item = &WeeklyLesson> {
        self.lessons.iter().filter(move |lesson| {
            lesson.subject_id == Some(enrollment.subject_id)
                && (lesson.course_id.is_none() || lesson.course_id == enrollment.course_id)
        })
    }
}

/// One way of taking a subject: one of its courses, or the subject itself
/// where it has none.
#[derive(Debug, Clone, Copy)]
struct Enrollment {
    subject_id: Uuid,
    course_id: Option<Uuid>,
}

#[cfg(test)]
mod tests {
    use super::*;

    const MATH: Uuid = Uuid::from_u128(1);
    const PHYSICS: Uuid = Uuid::from_u128(2);
    const BIOLOGY: Uuid = Uuid::from_u128(3);
    const MATH_LK: Uuid = Uuid::from_u128(11);
    const MATH_GK: Uuid = Uuid::from_u128(12);
    const PHYSICS_GK: Uuid = Uuid::from_u128(21);
    const BIOLOGY_GK: Uuid = Uuid::from_u128(31);

    fn lesson(day: i32, slot: i32, subject_id: Uuid, course_id: Option<Uuid>) -> WeeklyLesson {
        WeeklyLesson {
            day,
            slot,
            duration: 2,
            subject_id: Some(subject_id),
            course_id,
            ab_week: None,
        }
    }

    /// Math LK and Physics GK share a block; Math GK and Biology GK do not.
    fn abitur_year() -> GroupTimetable {
        GroupTimetable::new(
            vec![
                lesson(1, 1, MATH, Some(MATH_LK)),
                lesson(1, 1, PHYSICS, Some(PHYSICS_GK)),
                lesson(3, 3, MATH, Some(MATH_LK)),
                lesson(3, 3, PHYSICS, Some(PHYSICS_GK)),
                lesson(2, 1, MATH, Some(MATH_GK)),
                lesson(4, 5, BIOLOGY, Some(BIOLOGY_GK)),
            ],
            [
                (MATH_LK, MATH),
                (MATH_GK, MATH),
                (PHYSICS_GK, PHYSICS),
                (BIOLOGY_GK, BIOLOGY),
            ],
        )
    }

    fn course(subject_id: Uuid, course_id: Uuid) -> ExamAudience {
        ExamAudience::Course {
            subject_id,
            course_id,
        }
    }

    #[test]
    fn courses_of_one_block_never_share_a_student() {
        let year = abitur_year();
        assert!(!year.can_share_a_student(&[course(MATH, MATH_LK), course(PHYSICS, PHYSICS_GK)]));
    }

    #[test]
    fn courses_at_different_times_can_share_a_student() {
        let year = abitur_year();
        assert!(year.can_share_a_student(&[course(MATH, MATH_GK), course(BIOLOGY, BIOLOGY_GK)]));
    }

    #[test]
    fn two_courses_of_one_subject_never_share_a_student() {
        let year = abitur_year();
        assert!(!year.can_share_a_student(&[course(MATH, MATH_LK), course(MATH, MATH_GK)]));
    }

    #[test]
    fn a_whole_subject_shares_a_student_through_any_of_its_courses() {
        let year = abitur_year();
        let math = ExamAudience::Subject { subject_id: MATH };
        // Math GK does not clash with Physics GK.
        assert!(year.can_share_a_student(&[math, course(PHYSICS, PHYSICS_GK)]));
        assert!(year.can_share_a_student(&[math, course(MATH, MATH_LK)]));
    }

    #[test]
    fn a_whole_subject_shares_no_student_when_every_course_clashes() {
        let year = GroupTimetable::new(
            vec![
                lesson(1, 1, MATH, Some(MATH_LK)),
                lesson(1, 1, MATH, Some(MATH_GK)),
                lesson(1, 2, PHYSICS, None),
            ],
            [(MATH_LK, MATH), (MATH_GK, MATH)],
        );
        let math = ExamAudience::Subject { subject_id: MATH };
        let physics = ExamAudience::Subject {
            subject_id: PHYSICS,
        };
        assert!(!year.can_share_a_student(&[math, physics]));
    }

    #[test]
    fn subjects_held_at_the_same_time_never_share_a_student() {
        let class = GroupTimetable::new(
            vec![lesson(2, 5, PHYSICS, None), lesson(2, 5, BIOLOGY, None)],
            [],
        );
        let physics = ExamAudience::Subject {
            subject_id: PHYSICS,
        };
        let biology = ExamAudience::Subject {
            subject_id: BIOLOGY,
        };
        assert!(!class.can_share_a_student(&[physics, biology]));
    }

    #[test]
    fn subjects_taking_turns_in_a_and_b_weeks_share_their_students() {
        let in_week = |subject_id, ab_week| WeeklyLesson {
            ab_week,
            ..lesson(2, 5, subject_id, None)
        };
        let share_a_student = |physics_week, biology_week| {
            GroupTimetable::new(
                vec![
                    in_week(PHYSICS, physics_week),
                    in_week(BIOLOGY, biology_week),
                ],
                [],
            )
            .can_share_a_student(&[
                ExamAudience::Subject {
                    subject_id: PHYSICS,
                },
                ExamAudience::Subject {
                    subject_id: BIOLOGY,
                },
            ])
        };

        assert!(share_a_student(Some(AbWeek::A), Some(AbWeek::B)));
        assert!(!share_a_student(Some(AbWeek::A), Some(AbWeek::A)));
        assert!(!share_a_student(Some(AbWeek::A), None));
    }

    #[test]
    fn subjects_without_lessons_can_share_a_student() {
        let class = GroupTimetable::new(Vec::new(), []);
        let physics = ExamAudience::Subject {
            subject_id: PHYSICS,
        };
        let biology = ExamAudience::Subject {
            subject_id: BIOLOGY,
        };
        assert!(class.can_share_a_student(&[physics, biology]));
    }

    #[test]
    fn a_typed_in_subject_can_share_a_student() {
        let year = abitur_year();
        assert!(year.can_share_a_student(&[ExamAudience::Unknown, course(MATH, MATH_LK)]));
    }

    /// Where two a day are allowed, three exams have to meet in one student.
    #[test]
    fn a_day_is_full_only_when_one_student_could_write_all_of_its_exams() {
        const MATH_EXAM: Uuid = Uuid::from_u128(101);
        const PHYSICS_EXAM: Uuid = Uuid::from_u128(102);
        const BIOLOGY_EXAM: Uuid = Uuid::from_u128(103);

        let year = abitur_year();
        let math_lk = (MATH_EXAM, course(MATH, MATH_LK));
        let math_gk = (MATH_EXAM, course(MATH, MATH_GK));
        let physics = (PHYSICS_EXAM, course(PHYSICS, PHYSICS_GK));
        let biology = [course(BIOLOGY, BIOLOGY_GK)];

        assert_eq!(
            year.exams_beside(&biology, &[math_lk, physics], 1),
            Some(vec![MATH_EXAM])
        );
        // The Math LK is in the block of the Physics GK.
        assert_eq!(year.exams_beside(&biology, &[math_lk, physics], 2), None);
        assert_eq!(
            year.exams_beside(&biology, &[math_gk, physics], 2),
            Some(vec![MATH_EXAM, PHYSICS_EXAM])
        );
        assert_eq!(year.exams_beside(&biology, &[math_gk], 2), None);

        // The first exam of the day may be the one that doesn't fit.
        let biology_exam = (BIOLOGY_EXAM, biology[0]);
        assert_eq!(
            year.exams_beside(&[physics.1], &[math_lk, biology_exam], 1),
            Some(vec![BIOLOGY_EXAM])
        );
    }
}
