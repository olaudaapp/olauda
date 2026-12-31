use super::dto::FileDraftKind;
use crate::{
    assets::received_file::{MULTIPART_FIELD, ReceivedFile, multipart_error, read_field},
    error::{AppError, AppResult},
};
use axum::extract::Multipart;
use chrono::NaiveDate;

/// The text field a selection sends its school day in.
const DATE_FIELD: &str = "today";

const DATE_FIELD_MAX_BYTES: usize = 32;

/// Reads a selection: every `file` field, at most `max_files` of them, and
/// the chosen form and school day.
pub async fn read_selection(
    mut multipart: Multipart,
    max_files: usize,
) -> AppResult<(Vec<ReceivedFile>, NaiveDate, FileDraftKind)> {
    let mut files = Vec::new();
    let mut today = None;
    let mut kind = None;
    while let Some(mut field) = multipart.next_field().await.map_err(multipart_error)? {
        match field.name() {
            Some(MULTIPART_FIELD) => {
                if files.len() == max_files {
                    return Err(AppError::bad_request("Too many files."));
                }
                files.push(ReceivedFile::from_field(&mut field).await?);
            }
            Some("kind") => {
                if kind.is_some() {
                    return Err(AppError::bad_request("Duplicate draft kind."));
                }
                kind = Some(match read_field(&mut field, 16).await?.as_deref() {
                    Some(b"assignment") => FileDraftKind::Assignment,
                    Some(b"exam") => FileDraftKind::Exam,
                    Some(b"note") => FileDraftKind::Note,
                    _ => return Err(AppError::bad_request("Invalid draft kind.")),
                });
            }
            Some(DATE_FIELD) => {
                let text = read_field(&mut field, DATE_FIELD_MAX_BYTES)
                    .await?
                    .and_then(|bytes| String::from_utf8(bytes).ok());
                today = text.and_then(|text| text.trim().parse::<NaiveDate>().ok());
            }
            _ => {}
        }
    }

    if files.is_empty() {
        return Err(AppError::bad_request("No file was sent."));
    }
    let today = today.ok_or_else(|| AppError::bad_request("No valid school day was sent."))?;
    let kind = kind.ok_or_else(|| AppError::bad_request("Missing draft kind."))?;
    Ok((files, today, kind))
}
