//! Editing the group's subjects and their courses.

use super::service::{LeavingLessons, ScheduleEditor, remove_lessons_from_today};
use crate::{
    activity_log::record_activity,
    common::{
        group_type::{CourseType, GroupType, SubjectCategory, resolve_course_type},
        names::DisplayName,
    },
    error::{AppError, AppResult},
    items, notes, push,
    realtime::event::{GroupTopic, Notice, publish},
    schedule::{
        dto::{CourseDto, SubjectDto},
        past_courses::keep_past_courses,
    },
};
use serde_json::json;
use sqlx::PgExecutor;
use uuid::Uuid;

const SUBJECT_NAME_TAKEN: &str = "A subject with this name already exists.";
const COURSE_NAME_TAKEN: &str = "A course with this name already exists.";

/// Categories belong to exactly one kind of group, so a group that switched its
/// type keeps its old subjects but can only assign categories that fit now.
fn validate_category(group_type: GroupType, category: SubjectCategory) -> AppResult<()> {
    if group_type.allows_category(category) {
        Ok(())
    } else {
        Err(AppError::bad_request(format!(
            "This category is not available in this group. Allowed: {:?}.",
            group_type.subject_categories()
        )))
    }
}

impl ScheduleEditor {
    async fn group_type(&self, tenant_id: Uuid) -> AppResult<GroupType> {
        sqlx::query_scalar!(
            r#"SELECT group_type AS "group_type: GroupType" FROM groups WHERE id = $1"#,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(AppError::group_not_found)
    }

    pub async fn create_subject(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        name: &DisplayName,
        category: Option<SubjectCategory>,
        is_dalton: bool,
    ) -> AppResult<SubjectDto> {
        let group_type = self.group_type(tenant_id).await?;
        let category = category.unwrap_or_else(|| group_type.default_category());
        validate_category(group_type, category)?;

        let mut tx = self.db.begin().await?;

        let row = sqlx::query!(
            r#"INSERT INTO subjects (tenant_id, name, category, is_dalton) VALUES ($1, $2, $3, $4)
               RETURNING id, name, category AS "category: SubjectCategory", is_dalton"#,
            tenant_id,
            name.as_str(),
            category as SubjectCategory,
            is_dalton
        )
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, SUBJECT_NAME_TAKEN))?;

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:subject:create",
            json!({ "subjectId": row.id }),
        )
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(SubjectDto {
            id: row.id,
            name: row.name,
            category: row.category,
            is_dalton: row.is_dalton,
            courses: Vec::new(),
        })
    }

    pub async fn update_subject(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        name: Option<&DisplayName>,
        category: Option<SubjectCategory>,
        is_dalton: Option<bool>,
    ) -> AppResult<()> {
        let realign = match category {
            Some(category) => {
                let group_type = self.group_type(tenant_id).await?;
                validate_category(group_type, category)?;
                Some((group_type, category))
            }
            None => None,
        };

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE subjects
               SET name = COALESCE($3, name),
                   category = COALESCE($4, category),
                   is_dalton = COALESCE($5, is_dalton)
               WHERE id = $1 AND tenant_id = $2
               RETURNING id"#,
            id,
            tenant_id,
            name.map(DisplayName::as_str),
            category as Option<SubjectCategory>,
            is_dalton
        )
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, SUBJECT_NAME_TAKEN))?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        if let Some((group_type, category)) = realign {
            realign_course_types(&mut *tx, id, group_type, category).await?;
        }

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:subject:update",
            json!({ "subjectId": id }),
        )
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_subject(&self, tenant_id: Uuid, user_id: Uuid, id: Uuid) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        // The row lock makes lessons, courses and tasks that would reference
        // the subject wait until it is gone, so the check below cannot go stale.
        // Lessons of timetables that are over do not hold it back.
        let subject = sqlx::query!(
            r#"SELECT name,
                      EXISTS (
                          SELECT 1 FROM lessons l
                          JOIN timetable_lessons tl ON tl.lesson_id = l.id
                          WHERE l.subject_id = s.id
                            AND tl.timetable_id IN (SELECT timetables_from_today($2))
                      ) OR EXISTS (SELECT 1 FROM courses WHERE subject_id = s.id) AS "referenced!"
               FROM subjects s
               WHERE id = $1 AND tenant_id = $2
               FOR UPDATE"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        if subject.referenced {
            return Err(AppError::bad_request(
                "Subject is still referenced. Delete the referencing schedules or courses first.",
            ));
        }

        // Tasks and notes outlive their subject: they keep its name as a
        // custom label.
        items::subject::keep_name_of_deleted(&mut tx, id, &subject.name).await?;
        notes::service::keep_name_of_deleted_subject(&mut tx, id, &subject.name).await?;

        // So do the lessons of earlier timetables.
        sqlx::query!(
            r#"UPDATE lessons SET former_subject_name = $2, subject_id = NULL
               WHERE subject_id = $1"#,
            id,
            subject.name
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(r#"DELETE FROM subjects WHERE id = $1"#, id)
            .execute(&mut *tx)
            .await?;

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:subject:delete",
            json!({ "subjectId": id }),
        )
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(())
    }

    /// The type a course of this subject has to get, which only a GK/LK subject
    /// in an Abitur group leaves up to the client.
    async fn course_type_for_subject(
        &self,
        tenant_id: Uuid,
        subject_id: Uuid,
        requested: Option<CourseType>,
    ) -> AppResult<Option<CourseType>> {
        let category = sqlx::query_scalar!(
            r#"SELECT category AS "category: SubjectCategory" FROM subjects WHERE id = $1 AND tenant_id = $2"#,
            subject_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Subject not found"))?;

        let group_type = self.group_type(tenant_id).await?;
        resolve_course_type(group_type, category, requested)
            .map_err(|_| AppError::bad_request("This course type is set by the subject."))
    }

    pub async fn create_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        subject_id: Uuid,
        name: &DisplayName,
        course_type: Option<CourseType>,
    ) -> AppResult<CourseDto> {
        let course_type = self
            .course_type_for_subject(tenant_id, subject_id, course_type)
            .await?;

        let mut tx = self.db.begin().await?;

        let course = sqlx::query_as!(
            CourseDto,
            r#"INSERT INTO courses (tenant_id, name, subject_id, course_type) VALUES ($1, $2, $3, $4)
               RETURNING id, name, course_type AS "course_type: CourseType""#,
            tenant_id,
            name.as_str(),
            subject_id,
            course_type as Option<CourseType>
        )
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, COURSE_NAME_TAKEN))?;

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:course:create",
            json!({ "courseId": course.id, "subjectId": subject_id }),
        )
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(course)
    }

    pub async fn update_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        course_id: Uuid,
        name: &DisplayName,
        course_type: Option<CourseType>,
    ) -> AppResult<CourseDto> {
        let course = sqlx::query!(
            r#"SELECT subject_id, course_type AS "course_type: CourseType"
               FROM courses WHERE id = $1 AND tenant_id = $2"#,
            course_id,
            tenant_id
        )
        .fetch_optional(&self.db)
        .await?
        .ok_or_else(|| AppError::not_found("Course not found"))?;

        // A request that only renames the course keeps the type it has. A stale
        // 'zk' under a GK/LK subject is not a valid pick, so it falls back.
        let requested =
            course_type.or_else(|| course.course_type.filter(|kept| *kept != CourseType::Zk));
        let course_type = self
            .course_type_for_subject(tenant_id, course.subject_id, requested)
            .await?;

        let mut tx = self.db.begin().await?;

        sqlx::query!(
            r#"UPDATE courses SET name = $1, course_type = $2 WHERE id = $3"#,
            name.as_str(),
            course_type as Option<CourseType>,
            course_id
        )
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::name_taken_on_conflict(e, COURSE_NAME_TAKEN))?;

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:course:update",
            json!({ "courseId": course_id, "name": name.as_str() }),
        )
        .await?;

        publish(&mut *tx, [Notice::group(tenant_id, GroupTopic::Subjects)]).await?;
        tx.commit().await?;

        Ok(CourseDto {
            id: course_id,
            name: name.as_str().to_owned(),
            course_type,
        })
    }

    pub async fn delete_course(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        course_id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let course = sqlx::query!(
            r#"SELECT name, ARRAY(SELECT user_id FROM user_courses
                                  WHERE course_id = $1) AS "members!"
               FROM courses WHERE id = $1 AND tenant_id = $2
               FOR UPDATE"#,
            course_id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Course not found"))?;

        // Deleting the course also removes its enrollments, and its lessons
        // from today on. Select the audience before both disappear.
        push::course_removal(&mut tx, tenant_id, user_id, course_id).await?;

        // Past weeks keep the lessons, whose they were and what became of them.
        remove_lessons_from_today(&mut tx, tenant_id, LeavingLessons::OfCourse(course_id)).await?;
        keep_past_courses(&mut tx, tenant_id, &course.members).await?;
        sqlx::query!(
            r#"DELETE FROM schedule_subs sub USING lessons l, groups g
               WHERE l.id = sub.lesson_id AND g.id = sub.tenant_id AND sub.course_id = $1
                 AND schedule_sub_date(sub.week_start, sub.day, l.day)
                     >= (now() AT TIME ZONE g.time_zone)::date"#,
            course_id
        )
        .execute(&mut *tx)
        .await?;
        sqlx::query!(
            r#"UPDATE lessons
               SET former_course_id = course_id, former_course_name = $2, course_id = NULL
               WHERE course_id = $1"#,
            course_id,
            course.name
        )
        .execute(&mut *tx)
        .await?;

        sqlx::query!(r#"DELETE FROM courses WHERE id = $1"#, course_id)
            .execute(&mut *tx)
            .await?;

        record_activity(
            &mut *tx,
            user_id,
            "group-admin:course:delete",
            json!({ "courseId": course_id }),
        )
        .await?;

        publish(
            &mut *tx,
            [
                Notice::group(tenant_id, GroupTopic::Subjects),
                Notice::group(tenant_id, GroupTopic::Schedule),
            ],
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }
}

/// Keeps the courses of a subject consistent with its category: a
/// Zusatzkurs subject makes all of them ZK, a regular group strips the type
/// entirely, and any other Abitur subject keeps the GK/LK picks it already
/// has while giving untyped courses the default.
async fn realign_course_types<'e>(
    db: impl PgExecutor<'e>,
    subject_id: Uuid,
    group_type: GroupType,
    category: SubjectCategory,
) -> AppResult<()> {
    if !group_type.uses_course_types() {
        sqlx::query!(
            r#"UPDATE courses SET course_type = NULL
               WHERE subject_id = $1 AND course_type IS NOT NULL"#,
            subject_id
        )
        .execute(db)
        .await?;

        return Ok(());
    }

    if category == SubjectCategory::Zk {
        sqlx::query!(
            r#"UPDATE courses SET course_type = 'zk'
               WHERE subject_id = $1 AND course_type IS DISTINCT FROM 'zk'"#,
            subject_id
        )
        .execute(db)
        .await?;

        return Ok(());
    }

    sqlx::query!(
        r#"UPDATE courses SET course_type = $2
           WHERE subject_id = $1 AND (course_type IS NULL OR course_type = 'zk')"#,
        subject_id,
        CourseType::Gk as CourseType
    )
    .execute(db)
    .await?;

    Ok(())
}
