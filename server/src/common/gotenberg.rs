//! Client for Gotenberg, the LibreOffice service that converts office
//! documents to PDF. It runs beside this server on the private network, so a
//! document never reaches a processor outside the deployment.
//!
//! LibreOffice opens documents members wrote, and a document can link to
//! remote images or files that LibreOffice would fetch while converting. So
//! the container must have no route to the internet or to other services
//! (an internal network shared with this server only), and runs with the
//! routes it does not need turned off: `--api-disable-download-from`,
//! `--webhook-disable` and `--chromium-disable-routes`.

use reqwest::{
    Client, Response,
    multipart::{Form, Part},
};
use std::{sync::Arc, time::Duration};

/// LibreOffice takes a few seconds for a typical document; Gotenberg gives up
/// on its own after 30 seconds by default.
const CONVERSION_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Debug, thiserror::Error)]
pub enum ConversionError {
    /// Gotenberg could not be reached, which says nothing about the document.
    #[error("Gotenberg is unreachable: {0}")]
    Unavailable(reqwest::Error),
    #[error("Gotenberg could not convert the document: {0}")]
    Failed(String),
}

impl From<reqwest::Error> for ConversionError {
    fn from(err: reqwest::Error) -> Self {
        if err.is_connect() {
            Self::Unavailable(err)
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

        if !response.status().is_success() {
            let status = response.status();
            let reason = response.text().await.unwrap_or_default();
            return Err(ConversionError::Failed(format!("{status}: {reason}")));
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
