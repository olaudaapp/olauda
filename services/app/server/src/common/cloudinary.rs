//! Client for Cloudinary, which stores and delivers the files members upload.
//! Only the server talks to its upload API: clients never receive upload
//! credentials, so every stored file has passed the server's checks first.
//! Clients load files through delivery URLs the server signs, so with strict
//! transformations turned on in the product environment, Cloudinary renders
//! no variant of a file the server did not ask for.

use crate::config::Config;
use base64::{Engine, engine::general_purpose::URL_SAFE};
use chrono::Utc;
use reqwest::{
    Client, Response, StatusCode,
    multipart::{Form, Part},
};
use serde::{Deserialize, Serialize};
use sha1::Sha1;
use sha2::{Digest, Sha256};
use std::{sync::Arc, time::Duration};
use uuid::Uuid;

/// Files carry up to a few megabytes, far more than the default timeout of the
/// shared HTTP client is meant for.
const TRANSFER_TIMEOUT: Duration = Duration::from_secs(60);

/// Cloudinary keeps images, which it can transform on delivery, apart from raw
/// files, which it serves as they are.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum ResourceType {
    Image,
    Raw,
}

impl ResourceType {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Raw => "raw",
        }
    }
}

/// What Cloudinary measured for an uploaded file: the size of an image or of
/// a PDF's first page, and how many pages a PDF has. Raw files have neither.
#[derive(Debug, Deserialize)]
pub struct UploadResult {
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub pages: Option<i32>,
}

/// The variants of a stored image clients load. Each one is a transformation
/// Cloudinary renders once and caches.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Delivery {
    /// The whole image, in the best format the browser accepts.
    Image,
    /// A square tile for grids and lists.
    ImagePreview,
    /// The first page of a PDF as a square tile.
    PdfPreview,
    /// One page of a PDF, counted from 1, wide enough to read when zoomed in.
    PdfPage(u32),
    /// A square picture for a notification. Fetched by the system's own
    /// image decoders, which may not read whatever format `f_auto` picks.
    NotificationAvatar,
    /// A square picture for the preview of a shared link. Messengers want at
    /// least 300 pixels, and not all of them read what `f_auto` picks.
    LinkPreview,
}

impl Delivery {
    fn transformation(self) -> String {
        const BASE: &str = "f_auto,q_auto";
        const TILE: &str = "c_fill,h_256,w_256";
        match self {
            Self::Image => BASE.to_owned(),
            Self::ImagePreview => format!("{BASE},{TILE}"),
            Self::PdfPreview => format!("{BASE},{TILE},pg_1"),
            Self::PdfPage(page) => format!("{BASE},c_limit,dn_200,w_1600,pg_{page}"),
            Self::NotificationAvatar => format!("f_png,{TILE}"),
            Self::LinkPreview => "f_jpg,q_auto,c_fill,h_600,w_600".to_owned(),
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum CloudinaryError {
    #[error(transparent)]
    Http(#[from] reqwest::Error),
    #[error("Cloudinary rejected the request: {0}")]
    Rejected(String),
    /// Any other failure status, with Cloudinary's reason, which says which
    /// credential or parameter it refused (e.g. an unknown API key, an
    /// invalid signature or a stale timestamp behind a 401).
    #[error("Cloudinary answered {status}: {message}")]
    Refused { status: StatusCode, message: String },
}

#[derive(Deserialize)]
struct ErrorResponse {
    error: ErrorMessage,
}

#[derive(Deserialize)]
struct ErrorMessage {
    message: String,
}

#[derive(Deserialize)]
struct DestroyResponse {
    result: String,
}

/// Where a file lives, both as the path of its public ID and as its folder
/// in the Media Library. The product environment uses dynamic folders, where
/// the two are independent and every upload has to name both.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AssetFolder {
    Tasks,
    GroupPictures,
    UserPictures,
}

impl AssetFolder {
    pub const fn path(self) -> &'static str {
        match self {
            Self::Tasks => "tasks",
            Self::GroupPictures => "group-pictures",
            Self::UserPictures => "user-pictures",
        }
    }

    /// A fresh, unguessable public ID in this folder. Raw assets keep their
    /// extension in the ID, as Cloudinary requires.
    pub fn new_public_id(self, raw_extension: Option<&str>) -> String {
        let stem = format!("{}/{}", self.path(), Uuid::new_v4().simple());
        match raw_extension {
            Some(extension) => format!("{stem}.{extension}"),
            None => stem,
        }
    }
}

#[derive(Clone)]
pub struct Cloudinary(Arc<Inner>);

struct Inner {
    http: Client,
    api_url: String,
    files_url: String,
    cloud_name: String,
    api_key: String,
    api_secret: String,
}

impl Cloudinary {
    pub fn new(http: Client, config: &Config) -> Self {
        Self(Arc::new(Inner {
            http,
            api_url: config.outside_services.cloudinary_api.clone(),
            files_url: config.outside_services.cloudinary_files.clone(),
            cloud_name: config.cloudinary_cloud_name.clone(),
            api_key: config.cloudinary_api_key.clone(),
            api_secret: config.cloudinary_api_secret.clone(),
        }))
    }

    #[cfg(test)]
    pub fn for_tests() -> Self {
        Self(Arc::new(Inner {
            http: Client::new(),
            api_url: "https://api.cloudinary.com".into(),
            files_url: "https://res.cloudinary.com".into(),
            cloud_name: "cloud".into(),
            api_key: "key".into(),
            api_secret: "secret".into(),
        }))
    }

    /// The URL clients load a variant of a stored image or PDF from.
    pub fn image_url(&self, public_id: &str, delivery: Delivery) -> String {
        self.signed_url(
            ResourceType::Image,
            Some(&delivery.transformation()),
            public_id,
        )
    }

    /// The file exactly as it was uploaded, to download it. Raw public IDs
    /// already end in their extension.
    pub fn original_url(
        &self,
        public_id: &str,
        resource_type: ResourceType,
        format: &str,
    ) -> String {
        match resource_type {
            ResourceType::Image => {
                self.signed_url(resource_type, None, &format!("{public_id}.{format}"))
            }
            ResourceType::Raw => self.signed_url(resource_type, None, public_id),
        }
    }

    /// Signs the transformation and source as Cloudinary's SDKs do: the first
    /// eight characters of the URL-safe Base64 SHA-1 of both, joined by a
    /// slash and suffixed with the API secret. Public IDs are made of
    /// characters that need no escaping.
    fn signed_url(
        &self,
        resource_type: ResourceType,
        transformation: Option<&str>,
        source: &str,
    ) -> String {
        let signed_path = match transformation {
            Some(transformation) => format!("{transformation}/{source}"),
            None => source.to_owned(),
        };
        let digest = Sha1::digest(format!("{signed_path}{}", self.0.api_secret));
        let signature = &URL_SAFE.encode(digest)[..8];

        format!(
            "{}/{}/{}/upload/s--{signature}--/{signed_path}",
            self.0.files_url,
            self.0.cloud_name,
            resource_type.as_str()
        )
    }

    fn endpoint(&self, resource_type: ResourceType, method: &str) -> String {
        format!(
            "{}/v1_1/{}/{}/{method}",
            self.0.api_url,
            self.0.cloud_name,
            resource_type.as_str()
        )
    }

    /// Signs `params` as Cloudinary expects: sorted by name, joined as a query
    /// string suffixed with the API secret. Only `&` is escaped, so a value
    /// cannot smuggle in another signed parameter.
    fn sign(&self, params: &mut [(&str, &str)]) -> String {
        params.sort_unstable_by_key(|&(name, _)| name);
        let joined = params
            .iter()
            .map(|(name, value)| format!("{name}={}", value.replace('&', "%26")))
            .collect::<Vec<_>>()
            .join("&");
        hex::encode(Sha256::digest(format!("{joined}{}", self.0.api_secret)))
    }

    /// Calls an Upload API method that takes no file, signing every parameter.
    async fn post_signed(
        &self,
        resource_type: ResourceType,
        method: &str,
        params: &[(&str, &str)],
    ) -> reqwest::Result<Response> {
        let timestamp = Utc::now().timestamp().to_string();
        let mut signed = [params, &[("timestamp", timestamp.as_str())]].concat();
        let signature = self.sign(&mut signed);
        let form = [
            signed.as_slice(),
            &[("api_key", &self.0.api_key), ("signature", &signature)],
        ]
        .concat();

        self.0
            .http
            .post(self.endpoint(resource_type, method))
            .form(&form)
            .send()
            .await
    }

    /// Stores `bytes` under `public_id` in `folder`. The caller has already
    /// verified the content, so the resource type is never left for Cloudinary
    /// to guess.
    pub async fn upload(
        &self,
        public_id: &str,
        folder: AssetFolder,
        resource_type: ResourceType,
        bytes: Vec<u8>,
    ) -> Result<UploadResult, CloudinaryError> {
        let timestamp = Utc::now().timestamp().to_string();
        let signature = self.sign(&mut [
            ("asset_folder", folder.path()),
            ("public_id", public_id),
            ("timestamp", timestamp.as_str()),
        ]);

        // The file name only names the part; Cloudinary stores the file under
        // the signed public ID.
        let form = Form::new()
            .text("api_key", self.0.api_key.clone())
            .text("asset_folder", folder.path())
            .text("public_id", public_id.to_owned())
            .text("timestamp", timestamp)
            .text("signature", signature)
            .part("file", Part::bytes(bytes).file_name("upload"));

        let response = self
            .0
            .http
            .post(self.endpoint(resource_type, "upload"))
            .timeout(TRANSFER_TIMEOUT)
            .multipart(form)
            .send()
            .await?;

        // A 400 means Cloudinary could not process the file itself, e.g. an
        // image whose signature is valid but whose content is broken.
        if response.status() == StatusCode::BAD_REQUEST {
            return Err(CloudinaryError::Rejected(error_message(response).await));
        }

        Ok(succeeded(response).await?.json().await?)
    }

    /// Fetches a stored file exactly as it was uploaded.
    pub async fn download(
        &self,
        public_id: &str,
        resource_type: ResourceType,
        format: &str,
    ) -> Result<Vec<u8>, CloudinaryError> {
        let bytes = self
            .0
            .http
            .get(self.original_url(public_id, resource_type, format))
            .timeout(TRANSFER_TIMEOUT)
            .send()
            .await?
            .error_for_status()?
            .bytes()
            .await?;

        Ok(bytes.into())
    }

    /// Deletes the asset and purges it from the CDN. An asset that is already
    /// gone counts as deleted.
    pub async fn destroy(
        &self,
        public_id: &str,
        resource_type: ResourceType,
    ) -> Result<(), CloudinaryError> {
        let response = self
            .post_signed(
                resource_type,
                "destroy",
                &[("public_id", public_id), ("invalidate", "true")],
            )
            .await?;
        let response: DestroyResponse = succeeded(response).await?.json().await?;

        match response.result.as_str() {
            "ok" | "not found" => Ok(()),
            other => Err(CloudinaryError::Rejected(other.to_owned())),
        }
    }
}

/// Passes a successful response on and turns any other into an error that
/// keeps Cloudinary's reason.
async fn succeeded(response: Response) -> Result<Response, CloudinaryError> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    Err(CloudinaryError::Refused {
        status,
        message: error_message(response).await,
    })
}

async fn error_message(response: Response) -> String {
    response
        .json::<ErrorResponse>()
        .await
        .map_or_else(|_| "unreadable error".to_owned(), |body| body.error.message)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cloudinary() -> Cloudinary {
        Cloudinary::for_tests()
    }

    #[test]
    fn new_public_ids_live_in_their_folder_and_keep_raw_extensions() {
        let image = AssetFolder::Tasks.new_public_id(None);
        let raw = AssetFolder::Tasks.new_public_id(Some("docx"));
        let picture = AssetFolder::GroupPictures.new_public_id(None);

        assert!(image.starts_with("tasks/") && !image.contains('.'));
        assert!(raw.starts_with("tasks/") && raw.ends_with(".docx"));
        assert!(picture.starts_with("group-pictures/"));
        assert_ne!(image, AssetFolder::Tasks.new_public_id(None));
    }

    /// Expected signatures computed with the official Python SDK's
    /// `cloudinary_url(..., sign_url=True)`.
    #[test]
    fn delivery_urls_are_signed_like_the_official_sdk() {
        let c = cloudinary();
        assert_eq!(
            c.image_url("tasks/abc", Delivery::Image),
            "https://res.cloudinary.com/cloud/image/upload/s--Z9Ch2GbI--/f_auto,q_auto/tasks/abc"
        );
        assert_eq!(
            c.original_url("tasks/abc", ResourceType::Image, "pdf"),
            "https://res.cloudinary.com/cloud/image/upload/s--qURFYhDz--/tasks/abc.pdf"
        );
        assert_eq!(
            c.original_url("tasks/abc.docx", ResourceType::Raw, "docx"),
            "https://res.cloudinary.com/cloud/raw/upload/s--gNKjF2sB--/tasks/abc.docx"
        );
    }

    #[test]
    fn pdf_variants_name_their_page() {
        let c = cloudinary();
        assert!(
            c.image_url("tasks/abc", Delivery::PdfPreview)
                .ends_with(",pg_1/tasks/abc")
        );
        assert!(
            c.image_url("tasks/abc", Delivery::PdfPage(3))
                .ends_with(",pg_3/tasks/abc")
        );
    }

    /// Expected value computed with the official Python SDK's `api_sign_request`.
    #[test]
    fn signs_like_the_official_sdk() {
        let signature = cloudinary().sign(&mut [
            ("timestamp", "1"),
            ("public_id", "a/b"),
            ("invalidate", "true"),
        ]);
        assert_eq!(
            signature,
            "c72af05206ba30163c7595bfd0025674f705077a7c99fdb9a8fdbce395161b50"
        );
    }

    #[test]
    fn escapes_ampersands_in_signed_values() {
        let signature = cloudinary().sign(&mut [("public_id", "a&timestamp=2")]);
        assert_eq!(
            signature,
            hex::encode(Sha256::digest("public_id=a%26timestamp=2secret"))
        );
    }
}
