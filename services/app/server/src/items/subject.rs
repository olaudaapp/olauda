//! What a task or note is about: a subject of its group, optionally narrowed
//! to one of the subject's courses, or a subject typed in by hand that the
//! group does not offer.

use crate::{
    common::names::{CUSTOM_SUBJECT_MAX_CHARS, DisplayName},
    error::{AppError, AppResult},
    items::dto::ItemSubjectDto,
};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// A subject reference once it is known to exist in the group.
pub enum ResolvedSubject {
    Group {
        subject_id: Uuid,
        course_id: Option<Uuid>,
    },
    Custom(DisplayName),
}

impl ResolvedSubject {
    pub fn subject_id(&self) -> Option<Uuid> {
        match self {
            Self::Group { subject_id, .. } => Some(*subject_id),
            Self::Custom(_) => None,
        }
    }

    pub fn course_id(&self) -> Option<Uuid> {
        match self {
            Self::Group { course_id, .. } => *course_id,
            Self::Custom(_) => None,
        }
    }

    pub fn custom_name(&self) -> Option<&str> {
        match self {
            Self::Group { .. } => None,
            Self::Custom(name) => Some(name.as_str()),
        }
    }
}

/// Checks a subject reference against the group. A hand-typed name that the
/// group does offer after all is linked to that subject, so it follows later
/// renames and course filters like any other.
pub async fn resolve_subject(
    db: &PgPool,
    tenant_id: Uuid,
    dto: &ItemSubjectDto,
) -> AppResult<ResolvedSubject> {
    match dto {
        ItemSubjectDto::Group {
            subject_id,
            course_id,
        } => {
            let valid = sqlx::query_scalar!(
                r#"SELECT EXISTS (
                       SELECT 1 FROM subjects s
                       WHERE s.id = $1 AND s.tenant_id = $2
                         AND ($3::uuid IS NULL
                              OR EXISTS (SELECT 1 FROM courses c WHERE c.id = $3 AND c.subject_id = s.id))
                   ) AS "valid!""#,
                subject_id,
                tenant_id,
                *course_id
            )
            .fetch_one(db)
            .await?;

            if !valid {
                return Err(AppError::bad_request(
                    "The subject or course does not belong to this group.",
                ));
            }

            Ok(ResolvedSubject::Group {
                subject_id: *subject_id,
                course_id: *course_id,
            })
        }
        ItemSubjectDto::Custom { custom_name } => {
            let name = DisplayName::parse(custom_name, CUSTOM_SUBJECT_MAX_CHARS, "subject")?;

            let offered = sqlx::query_scalar!(
                r#"SELECT id FROM subjects WHERE tenant_id = $1 AND lower(name) = lower($2)"#,
                tenant_id,
                name.as_str()
            )
            .fetch_optional(db)
            .await?;

            Ok(match offered {
                Some(subject_id) => ResolvedSubject::Group {
                    subject_id,
                    course_id: None,
                },
                None => ResolvedSubject::Custom(name),
            })
        }
    }
}

/// Tasks outlive their subject: they keep its name as a custom label.
pub async fn keep_name_of_deleted(
    db: &mut PgConnection,
    subject_id: Uuid,
    name: &str,
) -> AppResult<()> {
    sqlx::query!(
        r#"UPDATE items
           SET custom_subject = $2, subject_id = NULL, course_id = NULL
           WHERE subject_id = $1"#,
        subject_id,
        name
    )
    .execute(db)
    .await?;
    Ok(())
}
