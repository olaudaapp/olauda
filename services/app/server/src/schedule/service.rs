use super::{
    dto::{
        CourseDto, LessonDto, ScheduleConfigDto, ScheduleDto, ScheduleSubsQuery, SubjectDto,
        SubstitutionDto, TimetableDto, TimetablesDto,
    },
    personal::{CourseChoice, PastCourses, PersonalSchedule, TakenCourses, personal_schedule},
    stretches::{in_stretches, within},
    timetable::{ShortDays, Timetable, Timetables},
};
use crate::{
    common::{
        group_type::{GroupType, SubjectCategory},
        school_week::{AbWeek, AbWeeks, SchoolDays, WeekStart, today_at_school},
    },
    error::{AppError, AppResult},
    state::AppState,
};
use chrono::NaiveDate;
use sqlx::{PgExecutor, PgPool, types::Json};
use std::collections::HashMap;
use uuid::Uuid;

pub struct ScheduleService {
    pub(super) db: PgPool,
}

/// The whole group's schedule without its weekly changes.
pub struct GroupSchedule {
    pub timetables: Timetables,
    /// The lessons of every timetable, valid while it is in effect.
    pub lessons: Vec<LessonDto>,
}

/// The group's timetables in no particular order, which `Timetables` gives
/// them.
pub async fn load_timetables(
    db: impl PgExecutor<'_>,
    tenant_id: Uuid,
) -> Result<Vec<Timetable>, sqlx::Error> {
    let rows = sqlx::query!(
        r#"SELECT t.id, t.starts_on, t.schedule_config, t.school_days, t.has_ab_weeks,
                  (t.created_at AT TIME ZONE g.time_zone)::date AS "created_on!"
           FROM timetables t
           JOIN groups g ON g.id = t.tenant_id
           WHERE t.tenant_id = $1"#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| Timetable {
            id: row.id,
            starts_on: row.starts_on,
            config: ScheduleConfigDto::from_stored(row.schedule_config),
            school_days: SchoolDays::from_stored(row.school_days),
            has_ab_weeks: row.has_ab_weeks,
            created_on: row.created_on,
        })
        .collect())
}

impl ScheduleService {
    pub fn from_state(s: &AppState) -> Self {
        Self { db: s.db.clone() }
    }

    pub async fn timetables(&self, tenant_id: Uuid) -> AppResult<Timetables> {
        let (timetables, ab_weeks, short_days) = tokio::try_join!(
            load_timetables(&self.db, tenant_id),
            sqlx::query_scalar!(r#"SELECT ab_weeks FROM groups WHERE id = $1"#, tenant_id)
                .fetch_optional(&self.db),
            sqlx::query_as!(
                ShortDays,
                r#"SELECT id, start_date AS first, end_date AS last FROM short_days
                   WHERE tenant_id = $1 ORDER BY start_date"#,
                tenant_id
            )
            .fetch_all(&self.db),
        )?;

        Ok(Timetables::new(
            timetables,
            ab_weeks.flatten().and_then(AbWeeks::from_stored),
            short_days,
        ))
    }

    /// The lessons of each timetable on its school days, valid while it is in
    /// effect.
    async fn lessons_of(
        &self,
        tenant_id: Uuid,
        timetables: &Timetables,
    ) -> AppResult<Vec<LessonDto>> {
        // A lesson's week counts only while its timetable has A and B weeks.
        // A deleted subject or course leaves its name with the lessons of
        // earlier timetables.
        let rows = sqlx::query!(
            r#"SELECT tl.timetable_id, l.id, l.day, tl.slot, tl.duration, tl.room, l.is_dalton,
                      CASE WHEN t.has_ab_weeks THEN tl.ab_week END AS "ab_week: AbWeek",
                      l.subject_id, COALESCE(sub.name, l.former_subject_name) AS subject_name,
                      COALESCE(l.course_id, l.former_course_id) AS course_id,
                      COALESCE(c.name, l.former_course_name) AS course_name
               FROM timetable_lessons tl
               JOIN timetables t ON t.id = tl.timetable_id
               JOIN lessons l ON l.id = tl.lesson_id
               LEFT JOIN subjects sub ON sub.id = l.subject_id
               LEFT JOIN courses c ON c.id = l.course_id
               WHERE tl.tenant_id = $1 AND l.day = ANY(t.school_days)"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        let validity: HashMap<Uuid, (Option<NaiveDate>, Option<NaiveDate>)> = timetables
            .iter()
            .map(|timetable| {
                (
                    timetable.id,
                    (timetable.starts_on, timetables.last_day_of(timetable.id)),
                )
            })
            .collect();
        Ok(rows
            .into_iter()
            .filter_map(|row| {
                let (valid_from, valid_until) = *validity.get(&row.timetable_id)?;
                Some(LessonDto {
                    id: row.id,
                    day: row.day,
                    slot: row.slot,
                    duration: row.duration,
                    room: row.room,
                    subject_id: row.subject_id,
                    subject_name: row.subject_name,
                    course_id: row.course_id,
                    course_name: row.course_name,
                    is_dalton: row.is_dalton,
                    ab_week: row.ab_week,
                    valid_from,
                    valid_until,
                })
            })
            .collect())
    }

    /// The whole group's schedule, whoever takes which course.
    pub async fn group_schedule(&self, tenant_id: Uuid) -> AppResult<GroupSchedule> {
        let timetables = self.timetables(tenant_id).await?;
        let lessons = self.lessons_of(tenant_id, &timetables).await?;
        Ok(GroupSchedule {
            timetables,
            lessons,
        })
    }

    /// The group's schedule for the app; for a member who personalized it,
    /// without the lessons of courses they did not take at the time.
    pub async fn get_timetables(
        &self,
        tenant_id: Uuid,
        personalized_for: Option<Uuid>,
    ) -> AppResult<TimetablesDto> {
        // Read before the rest: one changed in between then counts as older
        // than it is, which an edit of it only asks about once too often.
        let revision = sqlx::query_scalar!(
            r#"SELECT schedule_revision FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(AppError::group_not_found)?;
        let (timetables, choice, today) = tokio::try_join!(
            self.timetables(tenant_id),
            self.choice_of(tenant_id, personalized_for),
            today_at_school(&self.db, tenant_id),
        )?;
        let lessons = self.lessons_of(tenant_id, &timetables).await?;

        let (lessons, hidden_by_courses) = if choice.only_own_courses() {
            let has = |courses: &TakenCourses, lesson: &LessonDto| {
                lesson.course_id.is_none_or(|id| courses.has(id))
            };
            let hidden = lessons
                .iter()
                .filter(|lesson| lesson.is_in_effect(today) && !has(&choice.courses, lesson))
                .count();
            let own = lessons
                .iter()
                .flat_map(|lesson| {
                    choice
                        .over_time()
                        .filter(|(_, courses)| has(courses, lesson))
                        .filter_map(|(days, _)| within(lesson, days))
                })
                .collect();
            (own, hidden)
        } else {
            (lessons, 0)
        };

        Ok(TimetablesDto {
            timetables: timetables
                .iter()
                .map(|timetable| TimetableDto {
                    id: timetable.id,
                    starts_on: timetable.starts_on,
                    schedule_config: timetable.config.clone(),
                    school_days: timetable.school_days.clone(),
                    has_ab_weeks: timetable.has_ab_weeks,
                    created_on: timetable.created_on,
                })
                .collect(),
            lessons: in_stretches(lessons),
            ab_weeks: timetables.ab_weeks,
            short_days: timetables.short_days.into_iter().map(Into::into).collect(),
            past_courses: choice.past_courses.into_iter().map(Into::into).collect(),
            hidden_by_courses,
            revision,
        })
    }

    /// The timetable of today for native apps from before there were several.
    pub async fn get_schedule(
        &self,
        tenant_id: Uuid,
        personalized_for: Option<Uuid>,
    ) -> AppResult<ScheduleDto> {
        let (schedule, today) = tokio::try_join!(
            self.get_timetables(tenant_id, personalized_for),
            today_at_school(&self.db, tenant_id),
        )?;
        let has_ab_weeks = schedule
            .timetables
            .iter()
            .rfind(|timetable| timetable.starts_on.is_none_or(|first| first <= today))
            .is_some_and(|timetable| timetable.has_ab_weeks);
        Ok(ScheduleDto {
            lessons: schedule
                .lessons
                .into_iter()
                .filter(|lesson| lesson.is_in_effect(today))
                .collect(),
            ab_weeks: schedule.ab_weeks.filter(|_| has_ab_weeks),
            hidden_by_courses: schedule.hidden_by_courses,
        })
    }

    /// The member's schedule as the app shows it to them, for those who read
    /// it outside the app: their calendar feed and their AI assistants.
    pub async fn member_schedule(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
    ) -> AppResult<PersonalSchedule> {
        let (timetables, subjects, choice) = tokio::try_join!(
            self.timetables(tenant_id),
            self.get_subjects(tenant_id),
            self.choice_of(tenant_id, Some(user_id)),
        )?;
        let lessons = self.lessons_of(tenant_id, &timetables).await?;
        let subject_courses: HashMap<Uuid, Vec<CourseDto>> = subjects
            .into_iter()
            .map(|subject| (subject.id, subject.courses))
            .collect();
        Ok(personal_schedule(
            timetables,
            &lessons,
            &subject_courses,
            &choice,
        ))
    }

    /// The courses the member takes now; none for someone who isn't one.
    pub async fn taken_courses(&self, tenant_id: Uuid, user_id: Uuid) -> AppResult<TakenCourses> {
        Ok(self.choice_of(tenant_id, Some(user_id)).await?.courses)
    }

    /// How the member picked their courses in the group. A caller who is not
    /// a member has picked none, and neither has the group as a whole.
    async fn choice_of(&self, tenant_id: Uuid, user_id: Option<Uuid>) -> AppResult<CourseChoice> {
        let Some(user_id) = user_id else {
            return Ok(CourseChoice::default());
        };
        let (row, past) = tokio::try_join!(
            sqlx::query!(
                r#"SELECT g.group_type AS "group_type: GroupType", ur.personalized,
                          ur.done_course_setup,
                          taken_courses(ur.user_id, g.id) AS "courses!: Json<HashMap<Uuid, Uuid>>"
                   FROM user_roles ur
                   JOIN groups g ON g.id = ur.tenant_id
                   WHERE ur.user_id = $1 AND ur.tenant_id = $2"#,
                user_id,
                tenant_id
            )
            .fetch_optional(&self.db),
            sqlx::query!(
                r#"SELECT choice.last_day, choice.courses AS "courses: Json<HashMap<Uuid, Uuid>>"
                   FROM past_course_choices choice
                   JOIN user_roles member ON member.id = choice.membership_id
                   WHERE member.user_id = $1 AND member.tenant_id = $2
                   ORDER BY choice.last_day"#,
                user_id,
                tenant_id
            )
            .fetch_all(&self.db),
        )?;

        Ok(row.map_or_else(CourseChoice::default, |row| CourseChoice {
            group_type: row.group_type,
            chosen: row.done_course_setup,
            personalized: row.personalized,
            courses: TakenCourses(row.courses.0),
            past_courses: past
                .into_iter()
                .map(|choice| PastCourses {
                    last_day: choice.last_day,
                    courses: TakenCourses(choice.courses.0),
                })
                .collect(),
        }))
    }

    pub async fn get_subs(
        &self,
        tenant_id: Uuid,
        weeks: ScheduleSubsQuery,
    ) -> AppResult<Vec<SubstitutionDto>> {
        let subs = sqlx::query!(
            r#"SELECT id, lesson_id, course_id, week_start, day, slot, duration, subject, room,
                      cancelled, created_at
               FROM schedule_subs
               WHERE tenant_id = $1
                 AND ($2::date IS NULL OR week_start >= $2)
                 AND ($3::date IS NULL OR week_start <= $3)
               ORDER BY week_start"#,
            tenant_id,
            weeks.from.map(WeekStart::monday),
            weeks.to.map(WeekStart::monday)
        )
        .fetch_all(&self.db)
        .await?;

        Ok(subs
            .into_iter()
            .map(|s| SubstitutionDto {
                id: s.id,
                lesson_id: s.lesson_id,
                course_id: s.course_id,
                week_start: s.week_start,
                // The column is text, while lessons name their day by number.
                day: s.day.and_then(|day| day.parse().ok()),
                slot: s.slot,
                duration: s.duration,
                subject: s.subject,
                room: s.room,
                cancelled: s.cancelled,
                created_at: s.created_at,
            })
            .collect())
    }

    pub async fn get_subjects(&self, tenant_id: Uuid) -> AppResult<Vec<SubjectDto>> {
        let subjects = sqlx::query!(
            r#"SELECT s.id, s.name, s.category AS "category: SubjectCategory", s.is_dalton,
                      COALESCE(
                          json_agg(json_build_object('id', c.id, 'name', c.name, 'courseType', c.course_type) ORDER BY c.name) FILTER (WHERE c.id IS NOT NULL),
                          '[]'::json
                      ) AS "courses!: Json<Vec<CourseDto>>"
               FROM subjects s
               LEFT JOIN courses c ON c.subject_id = s.id
               WHERE s.tenant_id = $1
               GROUP BY s.id ORDER BY s.name"#,
            tenant_id
        )
        .fetch_all(&self.db)
        .await?;

        Ok(subjects
            .into_iter()
            .map(|s| SubjectDto {
                id: s.id,
                name: s.name,
                category: s.category,
                is_dalton: s.is_dalton,
                courses: s.courses.0,
            })
            .collect())
    }
}
