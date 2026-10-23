//! `server migrate-accounts`: copies the accounts the API held before sign-in
//! moved to the authorization server, once, from the `legacy_auth` schema
//! the migration set them aside in. Accounts imported before are skipped
//! there, so the command can run again after it failed halfway.

use crate::{
    common::encryption::{EncryptedPayload, EncryptionService},
    identity::client::AuthServerClient,
};
use anyhow::Context;
use reqwest::Method;
use shared::{
    locale::Locale,
    service::{
        ImportResultDto, ImportedAccount, ImportedAccountsDto, ImportedGoogleLink,
        ImportedRecoveryCode,
    },
};
use sqlx::PgPool;
use std::collections::HashMap;
use uuid::Uuid;

/// Small enough for the authorization server's body limit, with a few
/// recovery codes per account.
const BATCH_SIZE: i64 = 25;

pub async fn run(
    db: &PgPool,
    encryption: &EncryptionService,
    auth_server: &AuthServerClient,
) -> anyhow::Result<()> {
    let mut after = Uuid::nil();
    let (mut seen, mut imported) = (0, 0);

    loop {
        let accounts = load_batch(db, encryption, after).await?;
        let Some(last) = accounts.last() else {
            break;
        };
        after = last.id;
        seen += accounts.len();

        let result: ImportResultDto = auth_server
            .call(
                Method::POST,
                "/accounts/import",
                None,
                Some(&ImportedAccountsDto { accounts }),
            )
            .await
            .map_err(|e| anyhow::anyhow!("The authorization server refused a batch: {e}"))?;
        imported += result.imported;
    }

    tracing::info!(
        seen,
        imported,
        "Accounts copied to the authorization server"
    );
    Ok(())
}

async fn load_batch(
    db: &PgPool,
    encryption: &EncryptionService,
    after: Uuid,
) -> anyhow::Result<Vec<ImportedAccount>> {
    let rows = sqlx::query!(
        r#"SELECT id AS "id!", email AS "email!", password_hash, mfa_secret, mfa_last_used_step,
                  language AS "language!", suspended AS "suspended!", last_login_at,
                  created_at AS "created_at!"
           FROM legacy_auth.accounts
           WHERE id > $1
           ORDER BY id
           LIMIT $2"#,
        after,
        BATCH_SIZE
    )
    .fetch_all(db)
    .await?;

    let ids: Vec<Uuid> = rows.iter().map(|row| row.id).collect();

    let mut google: HashMap<Uuid, ImportedGoogleLink> = sqlx::query!(
        r#"SELECT user_id AS "user_id!", provider_user_id AS "provider_user_id!",
                  provider_email AS "provider_email!", linked_at AS "linked_at!"
           FROM legacy_auth.google_links
           WHERE user_id = ANY($1)"#,
        &ids
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(|row| {
        (
            row.user_id,
            ImportedGoogleLink {
                provider_user_id: row.provider_user_id,
                provider_email: row.provider_email,
                linked_at: row.linked_at,
            },
        )
    })
    .collect();

    let mut recovery_codes: HashMap<Uuid, Vec<ImportedRecoveryCode>> = HashMap::new();
    for row in sqlx::query!(
        r#"SELECT user_id AS "user_id!", code_hash AS "code_hash!", created_at AS "created_at!",
                  used_at
           FROM legacy_auth.recovery_codes
           WHERE user_id = ANY($1)"#,
        &ids
    )
    .fetch_all(db)
    .await?
    {
        recovery_codes
            .entry(row.user_id)
            .or_default()
            .push(ImportedRecoveryCode {
                code_hash: hex::encode(row.code_hash),
                created_at: row.created_at,
                used_at: row.used_at,
            });
    }

    let mut accounts = Vec::with_capacity(rows.len());
    for row in rows {
        // Decrypted with the API's key, so the authorization server can
        // encrypt it again with its own.
        let totp_secret = match row.mfa_secret {
            Some(stored) => {
                let payload: EncryptedPayload = serde_json::from_value(stored)
                    .with_context(|| format!("Unreadable MFA secret of {}", row.id))?;
                Some(
                    encryption
                        .decrypt(&payload, &row.id.to_string())
                        .await
                        .map_err(|e| {
                            anyhow::anyhow!("MFA secret of {} not decrypted: {e}", row.id)
                        })?,
                )
            }
            None => None,
        };

        accounts.push(ImportedAccount {
            id: row.id,
            email: row.email,
            password_hash: row.password_hash,
            totp_secret,
            mfa_last_used_step: row.mfa_last_used_step,
            language: Locale::from_stored(Some(&row.language)),
            suspended: row.suspended,
            last_login_at: row.last_login_at,
            created_at: row.created_at,
            google: google.remove(&row.id),
            recovery_codes: recovery_codes.remove(&row.id).unwrap_or_default(),
        });
    }

    Ok(accounts)
}
