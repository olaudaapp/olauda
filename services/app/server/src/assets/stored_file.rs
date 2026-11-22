//! Stored files as the inventory describes them, and how they are shown.

use super::{
    dto::{ConversionDto, DocumentDto, FileContentDto, FileDto, ImageDto, PdfDto},
    file_kind::OfficeFormat,
};
use crate::{
    common::cloudinary::{Cloudinary, Delivery, ResourceType},
    error::{AppError, AppResult},
};
use sqlx::PgExecutor;
use std::collections::HashMap;
use uuid::Uuid;

/// How many pages of a PDF are shown as images; longer PDFs are downloaded to
/// read the rest. It also bounds the URLs a task list carries.
pub const MAX_SHOWN_PDF_PAGES: i32 = 40;

#[derive(Debug, Clone)]
pub struct StoredFile {
    pub name: Option<String>,
    pub content: StoredContent,
}

#[derive(Debug, Clone)]
pub enum StoredContent {
    Image {
        public_id: String,
        width: Option<i32>,
        height: Option<i32>,
    },
    Pdf(StoredPdf),
    Document {
        public_id: String,
        format: OfficeFormat,
        thumbnail_public_id: Option<String>,
        conversion: Conversion,
    },
}

#[derive(Debug, Clone)]
pub struct StoredPdf {
    pub public_id: String,
    pub page_count: Option<i32>,
    pub width: Option<i32>,
    pub height: Option<i32>,
}

#[derive(Debug, Clone)]
pub enum Conversion {
    Pending,
    Ready(StoredPdf),
    Failed,
}

/// The files of `asset_ids` that exist, by their ID.
pub async fn load<'e>(
    db: impl PgExecutor<'e>,
    asset_ids: &[Uuid],
) -> AppResult<HashMap<Uuid, StoredFile>> {
    if asset_ids.is_empty() {
        return Ok(HashMap::new());
    }

    // The joins on the same table hide from sqlx which columns are required,
    // so they are named explicitly.
    let rows = sqlx::query!(
        r#"SELECT a.id AS "id!", a.public_id AS "public_id!",
                  a.resource_type AS "resource_type!: ResourceType", a.format AS "format!",
                  a.original_name, a.width, a.height, a.page_count,
                  a.rendition_failed_at IS NOT NULL AS "conversion_failed!",
                  thumbnail.public_id AS "thumbnail_public_id?",
                  rendition.public_id AS "pdf_public_id?",
                  rendition.page_count AS "pdf_page_count?",
                  rendition.width AS "pdf_width?",
                  rendition.height AS "pdf_height?"
           FROM assets a
           LEFT JOIN assets thumbnail ON thumbnail.id = a.thumbnail_id
           LEFT JOIN assets rendition ON rendition.id = a.rendition_id
           WHERE a.id = ANY($1)"#,
        asset_ids
    )
    .fetch_all(db)
    .await?;

    rows.into_iter()
        .map(|row| {
            let content = match row.resource_type {
                ResourceType::Image if row.format == "pdf" => StoredContent::Pdf(StoredPdf {
                    public_id: row.public_id,
                    page_count: row.page_count,
                    width: row.width,
                    height: row.height,
                }),
                ResourceType::Image => StoredContent::Image {
                    public_id: row.public_id,
                    width: row.width,
                    height: row.height,
                },
                ResourceType::Raw => {
                    let format = OfficeFormat::from_extension(&row.format).ok_or_else(|| {
                        AppError::internal(format!("Stored raw file has format {}", row.format))
                    })?;
                    let conversion = match row.pdf_public_id {
                        Some(public_id) => Conversion::Ready(StoredPdf {
                            public_id,
                            page_count: row.pdf_page_count,
                            width: row.pdf_width,
                            height: row.pdf_height,
                        }),
                        None if row.conversion_failed => Conversion::Failed,
                        None => Conversion::Pending,
                    };
                    StoredContent::Document {
                        public_id: row.public_id,
                        format,
                        thumbnail_public_id: row.thumbnail_public_id,
                        conversion,
                    }
                }
            };
            let file = StoredFile {
                name: row.original_name,
                content,
            };
            Ok((row.id, file))
        })
        .collect()
}

impl StoredFile {
    pub fn to_dto(&self, cloudinary: &Cloudinary) -> FileDto {
        let content = match &self.content {
            StoredContent::Image {
                public_id,
                width,
                height,
            } => FileContentDto::Image(ImageDto {
                url: cloudinary.image_url(public_id, Delivery::Image),
                preview_url: cloudinary.image_url(public_id, Delivery::ImagePreview),
                width: *width,
                height: *height,
            }),
            StoredContent::Pdf(pdf) => FileContentDto::Pdf(pdf.to_dto(cloudinary)),
            StoredContent::Document {
                public_id,
                format,
                thumbnail_public_id,
                conversion,
            } => {
                let thumbnail_url = || {
                    thumbnail_public_id
                        .as_deref()
                        .map(|id| cloudinary.image_url(id, Delivery::ImagePreview))
                };
                let (preview_url, conversion) = match conversion {
                    Conversion::Ready(pdf) => {
                        let pdf = pdf.to_dto(cloudinary);
                        (Some(pdf.preview_url.clone()), ConversionDto::Ready { pdf })
                    }
                    Conversion::Pending => (thumbnail_url(), ConversionDto::Pending),
                    Conversion::Failed => (thumbnail_url(), ConversionDto::Failed),
                };
                FileContentDto::Document(DocumentDto {
                    format: *format,
                    download_url: cloudinary.original_url(
                        public_id,
                        ResourceType::Raw,
                        format.extension(),
                    ),
                    preview_url,
                    conversion,
                })
            }
        };

        FileDto {
            name: self.name.clone(),
            content,
        }
    }
}

impl StoredPdf {
    fn to_dto(&self, cloudinary: &Cloudinary) -> PdfDto {
        // PDFs stored before page counts were recorded show their first page.
        let page_count = self.page_count.unwrap_or(1);
        let shown = page_count.min(MAX_SHOWN_PDF_PAGES);
        let page_urls = (1..=shown)
            .map(|page| cloudinary.image_url(&self.public_id, Delivery::PdfPage(page as u32)))
            .collect();

        PdfDto {
            download_url: cloudinary.original_url(&self.public_id, ResourceType::Image, "pdf"),
            preview_url: cloudinary.image_url(&self.public_id, Delivery::PdfPreview),
            page_urls,
            pages_omitted: self.page_count.is_none_or(|count| count > shown),
            width: self.width,
            height: self.height,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pdf(page_count: Option<i32>) -> StoredPdf {
        StoredPdf {
            public_id: "tasks/abc".into(),
            page_count,
            width: Some(1240),
            height: Some(1754),
        }
    }

    #[test]
    fn short_pdfs_show_every_page() {
        let dto = pdf(Some(3)).to_dto(&Cloudinary::for_tests());

        assert_eq!(dto.page_urls.len(), 3);
        assert!(dto.page_urls[2].ends_with(",pg_3/tasks/abc"));
        assert!(!dto.pages_omitted);
    }

    #[test]
    fn long_pdfs_show_their_first_pages() {
        let dto = pdf(Some(MAX_SHOWN_PDF_PAGES + 1)).to_dto(&Cloudinary::for_tests());

        assert_eq!(dto.page_urls.len(), MAX_SHOWN_PDF_PAGES as usize);
        assert!(dto.pages_omitted);
    }

    #[test]
    fn pdfs_of_unknown_length_show_the_first_page() {
        let dto = pdf(None).to_dto(&Cloudinary::for_tests());

        assert_eq!(dto.page_urls.len(), 1);
        assert!(dto.pages_omitted);
    }

    #[test]
    fn documents_preview_their_pdf_once_converted() {
        let document = |conversion| StoredFile {
            name: Some("Blatt.docx".into()),
            content: StoredContent::Document {
                public_id: "tasks/abc.docx".into(),
                format: OfficeFormat::Docx,
                thumbnail_public_id: Some("tasks/thumb".into()),
                conversion,
            },
        };
        let preview = |file: StoredFile| match file.to_dto(&Cloudinary::for_tests()).content {
            FileContentDto::Document(document) => document.preview_url.unwrap(),
            other => panic!("not a document: {other:?}"),
        };

        assert!(preview(document(Conversion::Pending)).ends_with("/tasks/thumb"));
        assert!(preview(document(Conversion::Ready(pdf(Some(1))))).ends_with(",pg_1/tasks/abc"));
    }

    #[test]
    fn files_serialize_as_one_object_named_by_kind() {
        let file = StoredFile {
            name: Some("Blatt.docx".into()),
            content: StoredContent::Document {
                public_id: "tasks/abc.docx".into(),
                format: OfficeFormat::Docx,
                thumbnail_public_id: None,
                conversion: Conversion::Pending,
            },
        };
        let json = serde_json::to_value(file.to_dto(&Cloudinary::for_tests())).unwrap();

        assert_eq!(json["kind"], "document");
        assert_eq!(json["name"], "Blatt.docx");
        assert_eq!(json["format"], "docx");
        assert_eq!(
            json["conversion"],
            serde_json::json!({ "status": "pending" })
        );
        assert!(
            json["downloadUrl"]
                .as_str()
                .unwrap()
                .ends_with("/tasks/abc.docx")
        );
    }
}
