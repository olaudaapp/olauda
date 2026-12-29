//! Which days are short: the same periods, at the shorter times of their
//! timetable.

use super::{
    dto::{SaveShortDaysDto, ShortDaysDto},
    service::ScheduleService,
};
use crate::{
    error::{AppError, AppResult},
    holidays::days_off::ensure_near_and_in_order,
    realtime::event::{GroupTopic, Notice, publish},
};
use chrono::{Datelike, Utc};
use serde_json::json;
use sqlx::PgConnection;
use uuid::Uuid;

async fn record_and_publish(
    db: &mut PgConnection,
    tenant_id: Uuid,
    user_id: Uuid,
    kind: &str,
    days: &ShortDaysDto,
) -> AppResult<()> {
    sqlx::query!(
        r#"INSERT INTO user_activity (user_id, type, meta) VALUES ($1, $2, $3)"#,
        user_id,
        kind,
        json!({
            "tenantId": tenant_id,
            "startDate": days.start_date,
            "endDate": days.end_date,
        })
    )
    .execute(&mut *db)
    .await?;
    publish(db, [Notice::group(tenant_id, GroupTopic::Schedule)]).await?;
    Ok(())
}

impl ScheduleService {
    pub async fn add_short_days(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        dto: &SaveShortDaysDto,
    ) -> AppResult<ShortDaysDto> {
        ensure_near_and_in_order(dto.start_date, dto.end_date, Utc::now().year())?;
        let mut tx = self.db.begin().await?;

        let days = sqlx::query_as!(
            ShortDaysDto,
            r#"INSERT INTO short_days (tenant_id, start_date, end_date)
               VALUES ($1, $2, $3)
               RETURNING id, start_date, end_date"#,
            tenant_id,
            dto.start_date,
            dto.end_date
        )
        .fetch_one(&mut *tx)
        .await?;

        record_and_publish(
            &mut tx,
            tenant_id,
            user_id,
            "schedule:short_days:create",
            &days,
        )
        .await?;
        tx.commit().await?;

        Ok(days)
    }

    pub async fn update_short_days(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
        dto: &SaveShortDaysDto,
    ) -> AppResult<()> {
        ensure_near_and_in_order(dto.start_date, dto.end_date, Utc::now().year())?;
        let mut tx = self.db.begin().await?;

        let days = sqlx::query_as!(
            ShortDaysDto,
            r#"UPDATE short_days SET start_date = $3, end_date = $4
               WHERE id = $1 AND tenant_id = $2
               RETURNING id, start_date, end_date"#,
            id,
            tenant_id,
            dto.start_date,
            dto.end_date
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Short days not found."))?;

        record_and_publish(
            &mut tx,
            tenant_id,
            user_id,
            "schedule:short_days:update",
            &days,
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }

    pub async fn delete_short_days(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        id: Uuid,
    ) -> AppResult<()> {
        let mut tx = self.db.begin().await?;

        let days = sqlx::query_as!(
            ShortDaysDto,
            r#"DELETE FROM short_days WHERE id = $1 AND tenant_id = $2
               RETURNING id, start_date, end_date"#,
            id,
            tenant_id
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::not_found("Short days not found."))?;

        record_and_publish(
            &mut tx,
            tenant_id,
            user_id,
            "schedule:short_days:delete",
            &days,
        )
        .await?;
        tx.commit().await?;

        Ok(())
    }
}
