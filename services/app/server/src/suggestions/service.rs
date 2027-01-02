use super::{
    dto::{
        AnswerHomeworkQuestionDto, GivenHomeworkDto, GivenHomeworkQuery, HomeworkAnswer,
        HomeworkQuestionDto, KnownHomework, LessonHomeworkDto, LessonHomeworkQuery, RecapDaysDto,
        SuggestionsDto,
    },
    estimate::{
        self, Answer, AnswerRecord, COURSE_RECORD_LESSONS, CourseRecord, Evidence, Outcome,
    },
    member_lessons::{
        HadLesson, MAX_DAYS_TO_NEXT_LESSON, MemberCourses, SchoolDays, member_lessons,
    },
};
use crate::{
    activity_log::record_activity,
    common::role::{MemberRole, Role},
    error::{AppError, AppResult},
    holidays::{dto::HolidayDto, service::HolidayService},
    identity::extractors::TenantContext,
    items::category::{ItemCategory, ItemType},
    realtime::event::{AccountTopic, GroupTopic, Notice, publish},
    schedule::{
        dto::SubstitutionDto,
        service::{GroupSchedule, ScheduleService},
        timetable::weeks_between,
    },
    state::AppState,
};
use chrono::{DateTime, Days, NaiveDate, NaiveDateTime, NaiveTime, Utc};
use sqlx::{PgConnection, PgPool};
use std::collections::HashSet;
use uuid::Uuid;

/// After this many questions dismissed in a row, the member is not asked
/// again until they reset their suggestions.
const DISMISSALS_BEFORE_PAUSE: i64 = 3;

/// A lesson whose course does not meet again soon is settled after this many
/// days.
const DAYS_TO_SETTLE_WITHOUT_NEXT_LESSON: i32 = 14;

/// How many days in a row someone can be told the homework of.
const MAX_GIVEN_HOMEWORK_DAYS: i64 = 100;

/// Assignments that can be what a lesson gave as homework; one without a type
/// can be too.
const HOMEWORK_TYPES: [ItemType; 2] = [ItemType::Homework, ItemType::Preparation];

/// Exams that fill the lesson they are written in, unlike a short test, a
/// presentation or an oral exam.
const LESSON_FILLING_EXAMS: [ItemType; 2] = [ItemType::WrittenExam, ItemType::PracticalExam];

pub struct SuggestionService {
    db: PgPool,
    schedules: ScheduleService,
    holidays: HolidayService,
}

/// The member as their suggestions see them.
struct Member {
    /// `None` for a superadmin looking into a group they do not belong to.
    role: Option<MemberRole>,
    /// The time in the group's time zone.
    now: NaiveDateTime,
    subjects_with_courses: Vec<Uuid>,
    dismissed_in_a_row: i64,
}

/// The group's schedule, with what changes in it from one day to another.
struct Schedule {
    regular: GroupSchedule,
    subs: Vec<SubstitutionDto>,
    /// `None` when they could not be looked up.
    holidays: Option<Vec<HolidayDto>>,
}

impl Schedule {
    fn school_days(&self) -> SchoolDays<'_> {
        SchoolDays {
            lessons: &self.regular.lessons,
            timetables: &self.regular.timetables,
            subs: &self.subs,
            holidays: self.holidays.as_deref().unwrap_or_default(),
        }
    }
}

/// One lesson on one day, once a member was asked about it.
struct Occurrence {
    id: Uuid,
    settled: bool,
}

struct LessonEvidence {
    homework_added: bool,
    exam_due: bool,
    course: CourseRecord,
    answers: Vec<Answer>,
}

impl LessonEvidence {
    fn evidence(&self) -> Evidence<'_> {
        Evidence {
            course: self.course,
            exam_due: self.exam_due,
            answers: &self.answers,
        }
    }
}

impl SuggestionService {
    pub fn from_state(state: &AppState) -> Self {
        Self {
            db: state.db.clone(),
            schedules: ScheduleService::from_state(state),
            holidays: HolidayService::from_state(state),
        }
    }

    pub async fn suggestions(&self, tc: &TenantContext) -> AppResult<SuggestionsDto> {
        let (tenant_id, user_id) = (tc.tenant_id, tc.user.user_id);
        let member = self.member(tenant_id, user_id).await?;
        let today = member.now.date();
        let now = member.now.time();
        let (courses, schedule, missed_today) = tokio::try_join!(
            self.member_courses(tenant_id, user_id, &member),
            self.schedule(tenant_id, today, days_after(today, MAX_DAYS_TO_NEXT_LESSON)),
            self.is_recap_day(tenant_id, user_id, today),
        )?;
        let school = schedule.school_days();
        let lessons = member_lessons(today, &courses, &school);

        // Muted members have no say in what the group adds. Without the
        // holidays, a lesson might be asked about that never took place.
        let asks = member.role.is_some()
            && !missed_today
            && tc.ensure_not_muted().is_ok()
            && member.dismissed_in_a_row < DISMISSALS_BEFORE_PAUSE
            && schedule.holidays.is_some();
        let homework_question = if asks {
            self.homework_question(tenant_id, user_id, &school, &lessons, today, now)
                .await?
        } else {
            None
        };

        let recheck = lessons
            .iter()
            .map(|lesson| lesson.ends)
            .filter(|ends| *ends > now)
            .min()
            .map_or_else(
                || next_day(today).and_time(NaiveTime::MIN),
                |ends| today.and_time(ends),
            );

        Ok(SuggestionsDto {
            homework_question,
            recheck_at: self.instant(tenant_id, recheck).await?,
        })
    }

    /// What the group knows about the homework due in a lesson, told by the
    /// course's lesson before it.
    pub async fn lesson_homework(
        &self,
        tc: &TenantContext,
        LessonHomeworkQuery { lesson_id, date }: LessonHomeworkQuery,
    ) -> AppResult<LessonHomeworkDto> {
        const UNKNOWN: LessonHomeworkDto = LessonHomeworkDto {
            homework: KnownHomework::Unknown,
            question: None,
        };
        let (tenant_id, user_id) = (tc.tenant_id, tc.user.user_id);
        let member = self.member(tenant_id, user_id).await?;
        let today = member.now.date();
        // The lesson before is over by now, and this one is still ahead.
        if date < today || date > days_after(today, MAX_DAYS_TO_NEXT_LESSON) {
            return Ok(UNKNOWN);
        }

        let first_day = days_before(date, MAX_DAYS_TO_NEXT_LESSON);
        let (courses, schedule) = tokio::try_join!(
            self.member_courses(tenant_id, user_id, &member),
            self.schedule(tenant_id, first_day, date),
        )?;
        // Without the holidays, the lesson before may never have taken place.
        if schedule.holidays.is_none() {
            return Ok(UNKNOWN);
        }
        let school = schedule.school_days();
        let lessons = member_lessons(date, &courses, &school);
        let Some(lesson) = lessons
            .iter()
            .find(|lesson| lesson.lesson.id == lesson_id)
            .filter(|lesson| date.and_time(lesson.starts) > member.now)
        else {
            return Ok(UNKNOWN);
        };
        let Some((given_on, giving)) = school
            .previous_lesson(lesson, date, &courses)
            .filter(|(day, lesson)| day.and_time(lesson.ends) <= member.now)
        else {
            return Ok(UNKNOWN);
        };

        let due = date.and_time(lesson.starts);
        let occurrence = self
            .occurrence(tenant_id, &giving, given_on, Some(due))
            .await?;
        let (evidence, own_answer, missed, is_exam) = tokio::try_join!(
            self.evidence(occurrence.id),
            self.own_answer(occurrence.id, user_id),
            self.is_recap_day(tenant_id, user_id, given_on),
            self.is_filled_by_exam(tenant_id, lesson, date),
        )?;
        let known = Evidence {
            exam_due: evidence.exam_due || is_exam,
            ..evidence.evidence()
        };
        let homework = estimate::known_homework(evidence.homework_added, &known, own_answer);
        // Hardly anyone gives homework for a lesson with an exam, so nobody is
        // asked, but what classmates know of is still said.
        let may_answer = member.role.is_some()
            && !missed
            && !is_exam
            && tc.ensure_not_muted().is_ok()
            && own_answer.is_none();

        Ok(LessonHomeworkDto {
            homework,
            question: (homework == KnownHomework::Unsure && may_answer)
                .then(|| question_about(&giving, given_on, Some(date))),
        })
    }

    /// Records the member's answer to the question about a lesson they had,
    /// today or as long as its course has not met again.
    pub async fn answer_homework_question(
        &self,
        tc: &TenantContext,
        dto: AnswerHomeworkQuestionDto,
    ) -> AppResult<()> {
        tc.ensure_not_muted()?;
        let (tenant_id, user_id) = (tc.tenant_id, tc.user.user_id);
        let member = self.member(tenant_id, user_id).await?;
        if member.role.is_none() {
            return Err(AppError::forbidden("Only members answer suggestions."));
        }
        let (date, today) = (dto.lesson_date, member.now.date());
        if date > today || date < days_before(today, MAX_DAYS_TO_NEXT_LESSON) {
            return Err(no_longer_asked());
        }

        let last_day = days_after(date, MAX_DAYS_TO_NEXT_LESSON);
        let (courses, schedule) = tokio::try_join!(
            self.member_courses(tenant_id, user_id, &member),
            self.schedule(tenant_id, date, last_day),
        )?;
        let school = schedule.school_days();
        let lessons = member_lessons(date, &courses, &school);
        let lesson = lessons
            .iter()
            .find(|lesson| lesson.lesson.id == dto.lesson_id)
            .filter(|lesson| date.and_time(lesson.ends) <= member.now)
            .ok_or_else(no_longer_asked)?;
        let next_lesson = school.next_lesson_start(lesson, date);
        if date != today && next_lesson.is_none_or(|starts| starts <= member.now) {
            return Err(no_longer_asked());
        }
        let occurrence = self
            .occurrence(tenant_id, lesson, date, next_lesson)
            .await?;

        let mut tx = self.db.begin().await?;
        sqlx::query!(
            r#"INSERT INTO homework_answers (homework_lesson_id, user_id, answer)
               VALUES ($1, $2, $3)
               ON CONFLICT (homework_lesson_id, user_id)
               DO UPDATE SET answer = EXCLUDED.answer, answered_at = now()"#,
            occurrence.id,
            user_id,
            dto.answer.as_str()
        )
        .execute(&mut *tx)
        .await?;

        // A dismissal only hides the question from the member; an answer can
        // settle it for everyone who had the lesson.
        let notice = match dto.answer {
            HomeworkAnswer::Dismissed => {
                Notice::member(user_id, tenant_id, GroupTopic::Suggestions)
            }
            HomeworkAnswer::Yes | HomeworkAnswer::No => {
                Notice::group(tenant_id, GroupTopic::Suggestions)
            }
        };
        publish(&mut *tx, [notice]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// Which of the member's lessons gave homework and which gave none, for
    /// whoever missed them. Leaves out those nobody can tell about for sure.
    pub async fn given_homework(
        &self,
        tc: &TenantContext,
        GivenHomeworkQuery { from, to }: GivenHomeworkQuery,
    ) -> AppResult<Vec<GivenHomeworkDto>> {
        if !(0..MAX_GIVEN_HOMEWORK_DAYS).contains(&(to - from).num_days()) {
            return Err(AppError::bad_request("The days are out of range."));
        }
        let (tenant_id, user_id) = (tc.tenant_id, tc.user.user_id);
        let member = self.member(tenant_id, user_id).await?;
        let courses = self.member_courses(tenant_id, user_id, &member).await?;
        self.settle_finished_lessons(tenant_id).await?;

        let answered = sqlx::query!(
            r#"SELECT hl.id, hl.lesson_id AS "lesson_id!", hl.lesson_date, hl.subject_id,
                      hl.course_id, hl.outcome
               FROM homework_lessons hl
               WHERE hl.tenant_id = $1
                 AND hl.lesson_id IS NOT NULL
                 AND hl.lesson_date BETWEEN $2 AND $3
                 AND (hl.outcome IS NOT NULL
                      OR (hl.settled_at IS NULL
                          AND EXISTS (
                              SELECT 1 FROM homework_answers a
                              WHERE a.homework_lesson_id = hl.id AND a.answer <> 'dismissed'
                          )))
               ORDER BY hl.lesson_date"#,
            tenant_id,
            from,
            to
        )
        .fetch_all(&self.db)
        .await?;

        let mut given = Vec::new();
        for lesson in answered {
            if !courses.has_lesson(lesson.subject_id, lesson.course_id) {
                continue;
            }
            let gave_homework = match lesson.outcome {
                Some(outcome) => Some(outcome == Outcome::Homework.as_str()),
                None => {
                    let evidence = self.evidence(lesson.id).await?;
                    estimate::settled_outcome(evidence.homework_added, &evidence.evidence())
                        .map(|outcome| outcome == Outcome::Homework)
                }
            };
            given.extend(gave_homework.map(|gave_homework| GivenHomeworkDto {
                lesson_id: lesson.lesson_id,
                lesson_date: lesson.lesson_date,
                gave_homework,
            }));
        }
        Ok(given)
    }

    /// Whoever catches up on a day missed it, so nothing asks them about its
    /// lessons anymore, and the questions about them they dismissed no longer
    /// count towards the pause.
    pub async fn recap_days(&self, tc: &TenantContext, dto: RecapDaysDto) -> AppResult<()> {
        let (tenant_id, user_id) = (tc.tenant_id, tc.user.user_id);
        let member = self.member(tenant_id, user_id).await?;
        // A superadmin looking into the group is asked nothing anyway.
        if member.role.is_none() {
            return Ok(());
        }
        let today = member.now.date();
        let days: Vec<NaiveDate> = dto.days.into_iter().filter(|day| *day <= today).collect();

        let mut tx = self.db.begin().await?;
        // Older days are no longer asked about, so they are not remembered.
        let remembered = sqlx::query!(
            r#"INSERT INTO recap_days (tenant_id, user_id, day)
               SELECT $1, $2, missed.day FROM unnest($3::date[]) AS missed (day)
               WHERE missed.day >= $4
               ON CONFLICT DO NOTHING"#,
            tenant_id,
            user_id,
            &days,
            days_before(today, MAX_DAYS_TO_NEXT_LESSON)
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();
        let forgotten = sqlx::query!(
            r#"DELETE FROM homework_answers a
               USING homework_lessons hl
               WHERE hl.id = a.homework_lesson_id
                 AND hl.tenant_id = $1
                 AND hl.lesson_date = ANY($3)
                 AND a.user_id = $2
                 AND a.answer = 'dismissed'"#,
            tenant_id,
            user_id,
            &days
        )
        .execute(&mut *tx)
        .await?
        .rows_affected();

        if remembered + forgotten > 0 {
            publish(
                &mut *tx,
                [Notice::member(user_id, tenant_id, GroupTopic::Suggestions)],
            )
            .await?;
        }
        tx.commit().await?;

        Ok(())
    }

    /// Forgets what suggestions learned about the user: the questions they
    /// dismissed in a row, how well their answers matched, and the days they
    /// missed.
    pub async fn reset(&self, user_id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE users SET suggestions_reset_at = now() WHERE id = $1"#,
            user_id
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(r#"DELETE FROM recap_days WHERE user_id = $1"#, user_id)
            .execute(&mut *tx)
            .await?;

        record_activity(&mut *tx, user_id, "profile:suggestions:reset", None).await?;

        publish(&mut *tx, [Notice::account(user_id, AccountTopic::Profile)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The last lesson the member had today that is still worth asking about.
    async fn homework_question(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        school: &SchoolDays<'_>,
        lessons: &[HadLesson<'_>],
        today: NaiveDate,
        now: NaiveTime,
    ) -> AppResult<Option<HomeworkQuestionDto>> {
        self.settle_finished_lessons(tenant_id).await?;
        let answered = self.answered_lessons(tenant_id, user_id, today).await?;

        let unanswered = lessons
            .iter()
            .filter(|lesson| lesson.ends <= now && !answered.contains(&lesson.lesson.id));
        for lesson in unanswered {
            let next_lesson = school.next_lesson_start(lesson, today);
            let occurrence = self
                .occurrence(tenant_id, lesson, today, next_lesson)
                .await?;
            if occurrence.settled {
                continue;
            }
            let evidence = self.evidence(occurrence.id).await?;
            if estimate::worth_asking(evidence.homework_added, &evidence.evidence()) {
                return Ok(Some(question_about(
                    lesson,
                    today,
                    next_lesson.map(|starts| starts.date()),
                )));
            }
        }

        Ok(None)
    }

    async fn member(&self, tenant_id: Uuid, user_id: Uuid) -> AppResult<Member> {
        let row = sqlx::query!(
            r#"SELECT (now() AT TIME ZONE g.time_zone) AS "now!",
                      g.owner_id = u.id AS "is_owner!",
                      (SELECT ur.role_id FROM user_roles ur
                       WHERE ur.user_id = u.id AND ur.tenant_id = g.id) AS "role_id?",
                      ARRAY(SELECT DISTINCT c.subject_id FROM courses c
                            WHERE c.tenant_id = g.id) AS "subjects_with_courses!",
                      (SELECT count(*) FROM homework_answers a
                       WHERE a.user_id = u.id
                         AND a.answer = 'dismissed'
                         AND a.answered_at > COALESCE(u.suggestions_reset_at, '-infinity')
                         AND a.answered_at > COALESCE(
                             (SELECT max(b.answered_at) FROM homework_answers b
                              WHERE b.user_id = u.id AND b.answer <> 'dismissed'),
                             '-infinity'
                         )) AS "dismissed_in_a_row!"
               FROM groups g, users u
               WHERE g.id = $1 AND u.id = $2"#,
            tenant_id,
            user_id
        )
        .fetch_one(&self.db)
        .await?;

        Ok(Member {
            role: member_role(row.role_id, row.is_owner),
            now: row.now,
            subjects_with_courses: row.subjects_with_courses,
            dismissed_in_a_row: row.dismissed_in_a_row,
        })
    }

    async fn member_courses(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        member: &Member,
    ) -> AppResult<MemberCourses> {
        let taken = sqlx::query!(
            r#"SELECT uc.subject_id, uc.course_id
               FROM user_courses uc
               JOIN courses c ON c.id = uc.course_id
               WHERE uc.user_id = $1 AND c.tenant_id = $2"#,
            user_id,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(MemberCourses::new(
            taken.into_iter().map(|row| (row.subject_id, row.course_id)),
            member.subjects_with_courses.iter().copied(),
        ))
    }

    async fn schedule(
        &self,
        tenant_id: Uuid,
        first_day: NaiveDate,
        last_day: NaiveDate,
    ) -> AppResult<Schedule> {
        let (regular, subs, holidays) = tokio::join!(
            self.schedules.group_schedule(tenant_id),
            self.schedules
                .get_subs(tenant_id, weeks_between(first_day, last_day)),
            self.holidays
                .group_holidays_between(tenant_id, first_day, last_day),
        );

        Ok(Schedule {
            regular: regular?,
            subs: subs?,
            holidays: holidays
                .inspect_err(|error| {
                    tracing::warn!("Holidays not looked up for suggestions: {error}");
                })
                .ok(),
        })
    }

    /// Whether the member caught up on the day with the recap.
    async fn is_recap_day(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        day: NaiveDate,
    ) -> AppResult<bool> {
        Ok(sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM recap_days
                   WHERE tenant_id = $1 AND user_id = $2 AND day = $3
               ) AS "is_recap_day!""#,
            tenant_id,
            user_id,
            day
        )
        .fetch_one(&self.db)
        .await?)
    }

    /// Whether an exam takes up the lesson on the day.
    async fn is_filled_by_exam(
        &self,
        tenant_id: Uuid,
        lesson: &HadLesson<'_>,
        date: NaiveDate,
    ) -> AppResult<bool> {
        let lesson_filling_exams = LESSON_FILLING_EXAMS.map(ItemType::as_str);
        Ok(sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM items i
                   JOIN groups g ON g.id = i.tenant_id
                   WHERE i.tenant_id = $1
                     AND i.visible_to IS NULL
                     AND i.type = ANY($2)
                     AND i.subject_id = $3
                     AND ($4::uuid IS NULL OR i.course_id IS NULL OR i.course_id = $4)
                     AND (i.due_date AT TIME ZONE g.time_zone)::date = $5
               ) AS "is_filled!""#,
            tenant_id,
            &lesson_filling_exams[..] as &[&str],
            lesson.subject_id,
            lesson.lesson.course_id,
            date
        )
        .fetch_one(&self.db)
        .await?)
    }

    async fn answered_lessons(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        date: NaiveDate,
    ) -> AppResult<HashSet<Uuid>> {
        let lessons = sqlx::query_scalar!(
            r#"SELECT hl.lesson_id AS "lesson_id!"
               FROM homework_answers a
               JOIN homework_lessons hl ON hl.id = a.homework_lesson_id
               WHERE a.user_id = $1
                 AND hl.tenant_id = $2
                 AND hl.lesson_date = $3
                 AND hl.lesson_id IS NOT NULL"#,
            user_id,
            tenant_id,
            date
        )
        .fetch_all(&self.db)
        .await?;

        Ok(lessons.into_iter().collect())
    }

    /// The lesson on the day as recorded, recorded first if no member was
    /// asked about it yet.
    async fn occurrence(
        &self,
        tenant_id: Uuid,
        lesson: &HadLesson<'_>,
        date: NaiveDate,
        next_lesson: Option<NaiveDateTime>,
    ) -> AppResult<Occurrence> {
        let recorded = sqlx::query!(
            r#"WITH existing AS (
                   SELECT id, settled_at IS NOT NULL AS settled
                   FROM homework_lessons
                   WHERE lesson_id = $2 AND lesson_date = $3
               ), inserted AS (
                   INSERT INTO homework_lessons
                       (tenant_id, lesson_id, lesson_date, subject_id, course_id, starts_at, next_lesson_at)
                   SELECT g.id, $2, $3, $4, $5,
                          $6::timestamp AT TIME ZONE g.time_zone,
                          $7::timestamp AT TIME ZONE g.time_zone
                   FROM groups g
                   WHERE g.id = $1 AND NOT EXISTS (SELECT 1 FROM existing)
                   ON CONFLICT (lesson_id, lesson_date) DO NOTHING
                   RETURNING id, false AS settled
               )
               SELECT id AS "id!", settled AS "settled!" FROM existing
               UNION ALL
               SELECT id, settled FROM inserted"#,
            tenant_id,
            lesson.lesson.id,
            date,
            lesson.subject_id,
            lesson.lesson.course_id,
            date.and_time(lesson.starts),
            next_lesson
        )
        .fetch_optional(&self.db)
        .await?;

        if let Some(recorded) = recorded {
            return Ok(Occurrence {
                id: recorded.id,
                settled: recorded.settled,
            });
        }

        // Another request recorded it at the same moment.
        let recorded = sqlx::query!(
            r#"SELECT id, settled_at IS NOT NULL AS "settled!"
               FROM homework_lessons
               WHERE lesson_id = $1 AND lesson_date = $2"#,
            lesson.lesson.id,
            date
        )
        .fetch_one(&self.db)
        .await?;

        Ok(Occurrence {
            id: recorded.id,
            settled: recorded.settled,
        })
    }

    /// Whether the member said the lesson gave homework; `None` without an
    /// answer, or if they dismissed the question.
    async fn own_answer(&self, occurrence_id: Uuid, user_id: Uuid) -> AppResult<Option<bool>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT answer = 'yes' AS "has_homework!"
               FROM homework_answers
               WHERE homework_lesson_id = $1 AND user_id = $2 AND answer <> 'dismissed'"#,
            occurrence_id,
            user_id
        )
        .fetch_optional(&self.db)
        .await?)
    }

    async fn evidence(&self, occurrence_id: Uuid) -> AppResult<LessonEvidence> {
        let homework_types = HOMEWORK_TYPES.map(ItemType::as_str);
        let lesson_filling_exams = LESSON_FILLING_EXAMS.map(ItemType::as_str);
        let lesson = sqlx::query!(
            r#"SELECT EXISTS (
                          SELECT 1 FROM items i
                          WHERE i.tenant_id = hl.tenant_id
                            AND i.visible_to IS NULL
                            AND i.category = $3
                            AND (i.type IS NULL OR i.type = ANY($4))
                            AND i.subject_id = hl.subject_id
                            AND (hl.course_id IS NULL OR i.course_id IS NULL OR i.course_id = hl.course_id)
                            AND i.created_at >= hl.starts_at
                            AND (hl.next_lesson_at IS NULL OR i.created_at < hl.next_lesson_at)
                            AND (i.due_date AT TIME ZONE g.time_zone)::date > hl.lesson_date
                      ) AS "homework_added!",
                      EXISTS (
                          SELECT 1 FROM items i
                          WHERE i.tenant_id = hl.tenant_id
                            AND i.visible_to IS NULL
                            AND i.category = $5
                            AND i.type = ANY($6)
                            AND i.subject_id = hl.subject_id
                            AND (hl.course_id IS NULL OR i.course_id IS NULL OR i.course_id = hl.course_id)
                            AND (i.due_date AT TIME ZONE g.time_zone)::date = hl.lesson_date
                      ) AS "exam_due!",
                      record.with_homework AS "with_homework!",
                      record.without_homework AS "without_homework!"
               FROM homework_lessons hl
               JOIN groups g ON g.id = hl.tenant_id
               CROSS JOIN LATERAL (
                   SELECT count(*) FILTER (WHERE earlier.outcome = 'homework') AS with_homework,
                          count(*) FILTER (WHERE earlier.outcome = 'none') AS without_homework
                   FROM (
                       SELECT p.outcome FROM homework_lessons p
                       WHERE p.tenant_id = hl.tenant_id
                         AND p.subject_id = hl.subject_id
                         AND p.course_id IS NOT DISTINCT FROM hl.course_id
                         AND p.outcome IS NOT NULL
                         AND NOT p.exam_due
                         AND p.lesson_date < hl.lesson_date
                       ORDER BY p.lesson_date DESC
                       LIMIT $2
                   ) earlier
               ) record
               WHERE hl.id = $1"#,
            occurrence_id,
            COURSE_RECORD_LESSONS,
            ItemCategory::Assignment.as_str(),
            &homework_types[..] as &[&str],
            ItemCategory::Exam.as_str(),
            &lesson_filling_exams[..] as &[&str]
        )
        .fetch_one(&self.db);
        let answers = sqlx::query!(
            r#"SELECT a.answer = 'yes' AS "has_homework!",
                      g.owner_id = a.user_id AS "is_owner!",
                      ur.role_id AS "role_id?",
                      record.matched AS "matched!",
                      record.settled AS "settled!"
               FROM homework_answers a
               JOIN homework_lessons hl ON hl.id = a.homework_lesson_id
               JOIN groups g ON g.id = hl.tenant_id
               JOIN users u ON u.id = a.user_id
               LEFT JOIN user_roles ur ON ur.user_id = a.user_id AND ur.tenant_id = hl.tenant_id
               CROSS JOIN LATERAL (
                   SELECT count(*) FILTER (
                              WHERE (earlier.answer = 'yes') = (settled.outcome = 'homework')
                          ) AS matched,
                          count(*) AS settled
                   FROM homework_answers earlier
                   JOIN homework_lessons settled ON settled.id = earlier.homework_lesson_id
                   WHERE earlier.user_id = a.user_id
                     AND earlier.answer <> 'dismissed'
                     AND settled.outcome IS NOT NULL
                     AND earlier.answered_at > COALESCE(u.suggestions_reset_at, '-infinity')
               ) record
               WHERE a.homework_lesson_id = $1 AND a.answer <> 'dismissed'"#,
            occurrence_id
        )
        .fetch_all(&self.db);
        let (lesson, answers) = tokio::try_join!(lesson, answers)?;

        Ok(LessonEvidence {
            homework_added: lesson.homework_added,
            exam_due: lesson.exam_due,
            course: CourseRecord {
                homework: count(lesson.with_homework),
                none: count(lesson.without_homework),
            },
            answers: answers
                .into_iter()
                .map(|answer| Answer {
                    has_homework: answer.has_homework,
                    role: member_role(answer.role_id, answer.is_owner),
                    record: AnswerRecord {
                        matched: count(answer.matched),
                        settled: count(answer.settled),
                    },
                })
                .collect(),
        })
    }

    /// Settles the group's lessons whose course met again since, or that lie
    /// too far back to wait for it.
    async fn settle_finished_lessons(&self, tenant_id: Uuid) -> AppResult<()> {
        let finished = sqlx::query_scalar!(
            r#"SELECT hl.id
               FROM homework_lessons hl
               JOIN groups g ON g.id = hl.tenant_id
               WHERE hl.tenant_id = $1
                 AND hl.settled_at IS NULL
                 AND (hl.next_lesson_at <= now()
                      OR hl.lesson_date < (now() AT TIME ZONE g.time_zone)::date - $2::int)"#,
            tenant_id,
            DAYS_TO_SETTLE_WITHOUT_NEXT_LESSON
        )
        .fetch_all(&self.db)
        .await?;

        for occurrence_id in finished {
            let evidence = self.evidence(occurrence_id).await?;
            let outcome = estimate::settled_outcome(evidence.homework_added, &evidence.evidence());
            sqlx::query!(
                r#"UPDATE homework_lessons
                   SET outcome = $2, exam_due = $3, settled_at = now()
                   WHERE id = $1 AND settled_at IS NULL"#,
                occurrence_id,
                outcome.map(Outcome::as_str),
                evidence.exam_due
            )
            .execute(&self.db)
            .await?;
        }

        Ok(())
    }

    /// The moment a time of day in the group's time zone falls on.
    async fn instant(&self, tenant_id: Uuid, local: NaiveDateTime) -> AppResult<DateTime<Utc>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT ($2::timestamp AT TIME ZONE g.time_zone) AS "at!"
               FROM groups g WHERE g.id = $1"#,
            tenant_id,
            local
        )
        .fetch_one(&self.db)
        .await?)
    }
}

/// Links the homework of a lesson on the days of one timetable to the lesson that
/// takes its place there.
pub async fn relink_lesson(
    db: &mut PgConnection,
    from: Uuid,
    to: Uuid,
    first_day: Option<NaiveDate>,
    last_day: Option<NaiveDate>,
) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE homework_lessons SET lesson_id = $2
           WHERE lesson_id = $1
             AND lesson_date >= COALESCE($3, '-infinity'::date)
             AND lesson_date <= COALESCE($4, 'infinity'::date)"#,
        from,
        to,
        first_day,
        last_day
    )
    .execute(db)
    .await?;
    Ok(())
}

/// `None` for someone who does not belong to the group.
fn member_role(role_id: Option<i32>, is_owner: bool) -> Option<MemberRole> {
    let role = Role::from_db_id(i64::from(role_id?))?;
    Some(MemberRole::resolve(role, is_owner))
}

fn question_about(
    lesson: &HadLesson,
    date: NaiveDate,
    next_lesson_date: Option<NaiveDate>,
) -> HomeworkQuestionDto {
    HomeworkQuestionDto {
        lesson_id: lesson.lesson.id,
        lesson_date: date,
        subject_id: lesson.subject_id,
        subject_name: lesson.lesson.subject_name.clone().unwrap_or_default(),
        course_id: lesson.lesson.course_id,
        course_name: lesson.lesson.course_name.clone(),
        next_lesson_date,
    }
}

fn days_after(date: NaiveDate, days: u64) -> NaiveDate {
    date.checked_add_days(Days::new(days)).unwrap_or(date)
}

fn days_before(date: NaiveDate, days: u64) -> NaiveDate {
    date.checked_sub_days(Days::new(days)).unwrap_or(date)
}

fn next_day(date: NaiveDate) -> NaiveDate {
    date.succ_opt().unwrap_or(date)
}

/// Counts from the database are never negative, and never near `u32::MAX`.
fn count(value: i64) -> u32 {
    u32::try_from(value).unwrap_or(u32::MAX)
}

fn no_longer_asked() -> AppError {
    AppError::bad_request("The lesson is no longer asked about.")
}
