//! Client for Gotenberg, the LibreOffice service that converts office
//! documents to PDF. It runs beside this server on the private network, so a
//! document never reaches a processor outside the deployment.
//!
//! LibreOffice opens documents members wrote, and a document can link to
//! remote images or files that LibreOffice would fetch while converting.
//! Gotenberg therefore runs as a stack of its own that refuses every such
//! fetch (`deploy/converter/compose.yaml`).

use reqwest::{
    Client, Response, StatusCode,
    multipart::{Form, Part},
};
use std::{sync::Arc, time::Duration};

/// LibreOffice takes a few seconds for a typical document; Gotenberg gives up
/// on its own after 30 seconds by default.
const CONVERSION_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Debug, thiserror::Error)]
pub enum ConversionError {
    /// Gotenberg could not be reached or is overloaded, which says nothing
    /// about the document.
    #[error("Gotenberg is unavailable: {0}")]
    Unavailable(String),
    /// Includes a conversion that ran out of time: that is the document's
    /// doing more often than the converter's.
    #[error("Gotenberg could not convert the document: {0}")]
    Failed(String),
}

impl From<reqwest::Error> for ConversionError {
    fn from(err: reqwest::Error) -> Self {
        if err.is_connect() {
            Self::Unavailable(err.to_string())
        } else {
            Self::Failed(err.to_string())
        }
    }
}

#[derive(Clone)]
pub struct Gotenberg(Arc<Inner>);

struct Inner {
    http: Client,
    convert_url: String,
}

impl Gotenberg {
    pub fn new(http: Client, base_url: &str) -> Self {
        Self(Arc::new(Inner {
            http,
            convert_url: format!(
                "{}/forms/libreoffice/convert",
                base_url.trim_end_matches('/')
            ),
        }))
    }

    /// Converts a Word, PowerPoint or Excel document, named by its extension,
    /// to a PDF of at most `max_bytes`.
    pub async fn convert_to_pdf(
        &self,
        document: Vec<u8>,
        extension: &str,
        max_bytes: usize,
    ) -> Result<Vec<u8>, ConversionError> {
        // LibreOffice picks its import filter by the extension. A spreadsheet
        // is read on screen, not printed, so each sheet becomes one page
        // instead of being cut into print pages; the option only affects
        // spreadsheets. Images are scaled down to screen resolution, which
        // keeps scans and photos in slides from inflating the PDF.
        let form = Form::new()
            .part(
                "files",
                Part::bytes(document).file_name(format!("document.{extension}")),
            )
            .text("singlePageSheets", "true")
            .text("reduceImageResolution", "true")
            .text("maxImageResolution", "150");

        let response = self
            .0
            .http
            .post(&self.0.convert_url)
            .timeout(CONVERSION_TIMEOUT)
            .multipart(form)
            .send()
            .await?;

        let status = response.status();
        if !status.is_success() {
            let reason = format!("{status}: {}", response.text().await.unwrap_or_default());
            // These say the converter, or something on the way to it, cannot
            // take documents right now, not that this document is at fault.
            return Err(match status {
                StatusCode::TOO_MANY_REQUESTS
                | StatusCode::BAD_GATEWAY
                | StatusCode::SERVICE_UNAVAILABLE
                | StatusCode::GATEWAY_TIMEOUT => ConversionError::Unavailable(reason),
                _ => ConversionError::Failed(reason),
            });
        }

        read_capped(response, max_bytes).await
    }
}

/// Reads the body, giving up as soon as it grows past `max_bytes`.
async fn read_capped(mut response: Response, max_bytes: usize) -> Result<Vec<u8>, ConversionError> {
    let too_large = || ConversionError::Failed(format!("The PDF exceeds {max_bytes} bytes"));

    if response
        .content_length()
        .is_some_and(|length| length > max_bytes as u64)
    {
        return Err(too_large());
    }

    let mut pdf = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        if pdf.len() + chunk.len() > max_bytes {
            return Err(too_large());
        }
        pdf.extend_from_slice(&chunk);
    }

    Ok(pdf)
}
