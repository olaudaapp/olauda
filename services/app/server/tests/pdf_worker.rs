//! Runs the server's PDF worker the way the server does, as a process of its
//! own (`uploads::pdf_worker`).

#[cfg(target_os = "linux")]
use lopdf::{Dictionary, Stream};
use lopdf::{Document, Object, dictionary};
use std::{
    io::Write,
    process::{Command, Output, Stdio},
};

/// The page count and the cut flag that precede the PDF.
const ANSWER_HEADER_BYTES: usize = 5;

fn cut(pdf: &[u8], max_pages: u32) -> Output {
    let mut worker = Command::new(env!("CARGO_BIN_EXE_app-server"))
        .args(["cut-pdf", &max_pages.to_string()])
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    worker.stdin.take().unwrap().write_all(pdf).unwrap();
    worker.wait_with_output().unwrap()
}

fn document_with_pages(count: u32) -> Document {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let kids: Vec<Object> = (0..count)
        .map(|_| {
            document
                .add_object(dictionary! { "Type" => "Page", "Parent" => pages_id })
                .into()
        })
        .collect();
    document.objects.insert(
        pages_id,
        dictionary! { "Type" => "Pages", "Kids" => kids, "Count" => i64::from(count) }.into(),
    );
    let catalog = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    document.trailer.set("Root", catalog);
    document
}

fn saved(mut document: Document) -> Vec<u8> {
    let mut bytes = Vec::new();
    document.save_to(&mut bytes).unwrap();
    bytes
}

#[test]
fn cuts_a_pdf_to_its_first_pages() {
    let output = cut(&saved(document_with_pages(12)), 10);

    assert!(output.status.success());
    let (header, pdf) = output.stdout.split_at(ANSWER_HEADER_BYTES);
    assert_eq!(header, [0, 0, 0, 10, 1]);
    assert_eq!(Document::load_mem(pdf).unwrap().get_pages().len(), 10);
}

#[test]
fn fails_on_what_is_no_pdf() {
    let output = cut(b"%PDF-1.7 broken", 10);

    assert_eq!(output.status.code(), Some(1));
    assert!(output.stdout.is_empty());
}

/// A one-page PDF of a few kilobytes with a compressed object stream, which
/// holds an array of `numbers` numbers. Each takes two bytes there and many
/// times that once it is parsed. Written by hand, because the library leaves
/// object streams out of what it saves.
#[cfg(target_os = "linux")]
fn pdf_with_packed_array(numbers: usize) -> Vec<u8> {
    let array = [b"5 0 [".as_slice(), &b"0 ".repeat(numbers), b"]"].concat();
    let mut packed = Stream::new(Dictionary::new(), array);
    packed.compress().unwrap();

    let stream_header = format!(
        "<</Type/ObjStm/N 1/First 4/Filter/FlateDecode/Length {}>>\nstream\n",
        packed.content.len()
    );
    let objects = [
        b"<</Type/Catalog/Pages 2 0 R>>".to_vec(),
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>".to_vec(),
        b"<</Type/Page/Parent 2 0 R>>".to_vec(),
        [stream_header.as_bytes(), &packed.content, b"\nendstream"].concat(),
    ];

    let mut pdf = b"%PDF-1.5\n".to_vec();
    let mut xref = format!("xref\n0 {}\n0000000000 65535 f \n", objects.len() + 1);
    for (number, object) in (1..).zip(&objects) {
        xref += &format!("{:010} 00000 n \n", pdf.len());
        pdf.extend(format!("{number} 0 obj\n").as_bytes());
        pdf.extend(object);
        pdf.extend(b"\nendobj\n");
    }
    let trailer = format!(
        "trailer\n<</Size {}/Root 1 0 R>>\nstartxref\n{}\n%%EOF",
        objects.len() + 1,
        pdf.len()
    );
    pdf.extend(xref.as_bytes());
    pdf.extend(trailer.as_bytes());
    pdf
}

#[cfg(target_os = "linux")]
#[test]
fn a_pdf_that_unpacks_to_gigabytes_ends_only_the_worker() {
    use std::os::unix::process::ExitStatusExt;

    const SIGABRT: i32 = 6;

    let harmless = cut(&pdf_with_packed_array(1_000), 10);
    assert!(harmless.status.success());

    let bomb = pdf_with_packed_array(32 * 1024 * 1024);
    assert!(bomb.len() < 100 * 1024);
    let output = cut(&bomb, 10);
    assert_eq!(output.status.signal(), Some(SIGABRT));
    assert!(output.stdout.is_empty());
}
