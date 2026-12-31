//! A file on its way in: read from the request, recognised by its content and
//! re-encoded if it is an image, before it is stored.

use super::{
    file_kind::{self, MAX_UPLOAD_BYTES, OfficeFormat, Signature},
    image::{self, NormalizedImage},
};
use crate::error::{AppError, AppResult};
use axum::{
    extract::{
        Multipart,
        multipart::{Field, MultipartError},
    },
    http::StatusCode,
};

pub const MULTIPART_FIELD: &str = "file";

const FILE_NAME_MAX_CHARS: usize = 255;

/// A file as received, before anything about it is trusted.
pub struct ReceivedFile {
    bytes: Vec<u8>,
    name: Option<String>,
}

impl ReceivedFile {
    /// Reads the single `file` field, refusing to buffer more than
    /// [`MAX_UPLOAD_BYTES`].
    pub async fn read(mut multipart: Multipart) -> AppResult<Self> {
        while let Some(mut field) = multipart.next_field().await.map_err(multipart_error)? {
            if field.name() == Some(MULTIPART_FIELD) {
                return Self::from_field(&mut field).await;
            }
        }

        Err(AppError::bad_request("No file was sent."))
    }

    pub async fn from_field(field: &mut Field<'_>) -> AppResult<Self> {
        let name = field.file_name().and_then(display_file_name);
        let bytes = read_field(field, MAX_UPLOAD_BYTES)
            .await?
            .ok_or_else(file_too_large)?;
        Ok(Self { bytes, name })
    }

    /// Recognises the file by its content and re-encodes it if it is an image.
    pub async fn prepare(self) -> AppResult<PreparedUpload> {
        Ok(PreparedUpload {
            file: prepare(self.bytes).await?,
            name: self.name,
        })
    }

    pub fn into_bytes(self) -> Vec<u8> {
        self.bytes
    }
}

pub fn multipart_error(err: MultipartError) -> AppError {
    if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
        file_too_large()
    } else {
        AppError::bad_request("Malformed upload.")
    }
}

/// The field's bytes, or `None` once they would grow past `max_bytes`.
pub async fn read_field(field: &mut Field<'_>, max_bytes: usize) -> AppResult<Option<Vec<u8>>> {
    let mut bytes = Vec::new();
    while let Some(chunk) = field.chunk().await.map_err(multipart_error)? {
        if bytes.len() + chunk.len() > max_bytes {
            return Ok(None);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(Some(bytes))
}

/// Only the last path segment of a client-supplied name, without control
/// characters; anything unusable is dropped rather than failing the upload.
fn display_file_name(raw: &str) -> Option<String> {
    let base = raw.rsplit(['/', '\\']).next()?.trim();
    let valid = !base.is_empty()
        && base.chars().count() <= FILE_NAME_MAX_CHARS
        && !base.chars().any(char::is_control);

    valid.then(|| base.to_owned())
}

fn file_too_large() -> AppError {
    AppError::FileTooLarge {
        max_bytes: MAX_UPLOAD_BYTES as u64,
    }
}

/// An upload whose content was verified and, if it is an image, re-encoded.
pub enum PreparedFile {
    Image(NormalizedImage),
    Pdf(Vec<u8>),
    Office {
        format: OfficeFormat,
        bytes: Vec<u8>,
        preview: Option<NormalizedImage>,
    },
}

/// A verified upload with the name it was sent under.
pub struct PreparedUpload {
    pub name: Option<String>,
    pub file: PreparedFile,
}

/// Decoding images and reading archives is CPU-bound and may take a lot of
/// memory, so it runs off the async executor, a few at a time.
async fn prepare(bytes: Vec<u8>) -> AppResult<PreparedFile> {
    image::run_image_work(move || prepare_blocking(bytes))
        .await
        .map_err(|e| AppError::internal(format!("Preparing an upload failed: {e}")))?
        .ok_or(AppError::UnsupportedFile)
}

fn prepare_blocking(bytes: Vec<u8>) -> Option<PreparedFile> {
    match file_kind::sniff(&bytes)? {
        Signature::Image => image::normalize(&bytes).map(PreparedFile::Image),
        Signature::Pdf => Some(PreparedFile::Pdf(bytes)),
        Signature::Zip => {
            let document = file_kind::inspect_office(&bytes)?;
            // A broken preview costs only the preview.
            let preview = document.thumbnail.as_deref().and_then(image::normalize);
            Some(PreparedFile::Office {
                format: document.format,
                bytes,
                preview,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_keep_only_their_last_segment() {
        assert_eq!(
            display_file_name("Blatt 3.docx").as_deref(),
            Some("Blatt 3.docx")
        );
        assert_eq!(
            display_file_name(r"C:\Users\a\Blatt.pptx").as_deref(),
            Some("Blatt.pptx")
        );
        assert_eq!(display_file_name("../../x.xlsx").as_deref(), Some("x.xlsx"));
    }

    #[test]
    fn unusable_file_names_are_dropped() {
        assert_eq!(display_file_name(""), None);
        assert_eq!(display_file_name("dir/"), None);
        assert_eq!(display_file_name("a\nb.docx"), None);
        assert_eq!(display_file_name(&"a".repeat(256)), None);
    }
}
