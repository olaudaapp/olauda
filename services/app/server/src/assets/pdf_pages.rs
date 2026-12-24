//! Cuts a PDF down to its first pages before a model reads it. Gemini counts
//! every page of a PDF (about 540 input tokens each), while a picture costs
//! the same at any size, so only the pages bound what a draft may cost.

use lopdf::Document;

/// A PDF as the model is shown it.
#[derive(Debug, PartialEq, Eq)]
pub struct FirstPages {
    pub bytes: Vec<u8>,
    pub pages: usize,
    /// Pages after `pages` were left out, so the model saw only part of it.
    pub cut: bool,
}

/// The first `max_pages` pages of `pdf`, or `None` if it cannot be read
/// (broken or encrypted). What parsing takes has no bound here, so the server
/// leaves it to `pdf_worker`.
pub fn first_pages(pdf: Vec<u8>, max_pages: usize) -> Option<FirstPages> {
    let mut document = Document::load_mem(&pdf).ok()?;
    if document.is_encrypted() {
        return None;
    }
    let numbers: Vec<u32> = document.get_pages().into_keys().collect();
    if numbers.is_empty() || max_pages == 0 {
        return None;
    }
    if numbers.len() <= max_pages {
        return Some(FirstPages {
            bytes: pdf,
            pages: numbers.len(),
            cut: false,
        });
    }

    document.delete_pages(&numbers[max_pages..]);
    document.prune_objects();
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).ok()?;
    Some(FirstPages {
        bytes,
        pages: max_pages,
        cut: true,
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use lopdf::{Object, dictionary};

    pub(crate) fn pdf_with_pages(count: u32) -> Vec<u8> {
        let mut document = Document::with_version("1.5");
        let pages_id = document.new_object_id();
        let kids: Vec<Object> = (0..count)
            .map(|_| {
                document
                    .add_object(dictionary! {
                        "Type" => "Page",
                        "Parent" => pages_id,
                        "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
                    })
                    .into()
            })
            .collect();
        document.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => kids,
                "Count" => i64::from(count),
            }),
        );
        let catalog = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        document.trailer.set("Root", catalog);
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        bytes
    }

    #[test]
    fn keeps_a_short_pdf_as_it_was_sent() {
        let pdf = pdf_with_pages(3);

        let shown = first_pages(pdf.clone(), 10).unwrap();

        assert_eq!(
            shown,
            FirstPages {
                bytes: pdf,
                pages: 3,
                cut: false
            }
        );
    }

    #[test]
    fn cuts_a_long_pdf_to_its_first_pages() {
        let shown = first_pages(pdf_with_pages(60), 10).unwrap();

        assert_eq!((shown.pages, shown.cut), (10, true));
        let reread = Document::load_mem(&shown.bytes).unwrap();
        assert_eq!(reread.get_pages().len(), 10);
    }

    #[test]
    fn refuses_what_is_no_pdf() {
        assert_eq!(first_pages(b"%PDF-1.7 broken".to_vec(), 10), None);
        assert_eq!(first_pages(pdf_with_pages(2), 0), None);
    }
}
