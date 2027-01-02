use super::{
    dto::{SharedContentDto, SharedNoteDto, SharedTaskDto},
    service::ShareTarget,
};
use crate::{
    error::AppResult,
    items::category::{ItemCategory, ItemType},
};
use sqlx::PgPool;
use uuid::Uuid;

pub(super) async fn load(db: &PgPool, target: ShareTarget) -> AppResult<Option<SharedContentDto>> {
    Ok(match target {
        ShareTarget::Task(id) => task(db, id).await?.map(SharedContentDto::Task),
        ShareTarget::Note(id) => note(db, id).await?.map(SharedContentDto::Note),
    })
}

async fn task(db: &PgPool, id: Uuid) -> AppResult<Option<SharedTaskDto>> {
    Ok(sqlx::query_as!(
        SharedTaskDto,
        r#"SELECT i.category AS "category: ItemCategory", i.type AS "type: ItemType", i.title,
                  COALESCE(s.name, i.custom_subject) AS "subject_name!",
                  COALESCE(i.description, '') AS "description!",
                  COALESCE(i.editor_note, '') AS "editor_note!",
                  i.due_date AS "due_date!", g.time_zone,
                  (SELECT count(*) FROM item_attachments WHERE item_id = i.id) AS "file_count!"
           FROM items i
           JOIN groups g ON g.id = i.tenant_id
           LEFT JOIN subjects s ON s.id = i.subject_id
           WHERE i.id = $1 AND i.visible_to IS NULL"#,
        id
    )
    .fetch_optional(db)
    .await?)
}

async fn note(db: &PgPool, id: Uuid) -> AppResult<Option<SharedNoteDto>> {
    Ok(sqlx::query_as!(
        SharedNoteDto,
        r#"SELECT n.title, COALESCE(s.name, n.custom_subject) AS "subject_name!", n.content,
                  (SELECT count(*) FROM note_attachments WHERE note_id = n.id) AS "file_count!"
           FROM notes n
           LEFT JOIN subjects s ON s.id = n.subject_id
           WHERE n.id = $1"#,
        id
    )
    .fetch_optional(db)
    .await?)
}
