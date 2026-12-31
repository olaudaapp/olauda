//! Cuts members' PDFs in a process of its own.
//!
//! A PDF of a few kilobytes can describe objects that fill gigabytes once
//! they are parsed, and nothing in the file says so beforehand. So the server
//! starts itself again as a worker for each PDF, and the system bounds what
//! that worker may take: a PDF that exhausts its memory or time, or breaks
//! the parser, ends the worker and never the server.

use super::{
    conversion::MAX_PDF_BYTES,
    pdf_pages::{self, FirstPages},
};
use crate::assets::image::decode_slot;
use anyhow::Context;
use std::{
    io::{Read, Write},
    process::Stdio,
    time::Duration,
};
use tokio::{io::AsyncWriteExt, process::Command};

/// The server's first argument when it is started as the worker; the second
/// is the number of pages to keep.
pub const COMMAND: &str = "cut-pdf";

/// Ordinary PDFs of `MAX_PDF_BYTES` stay far below both.
#[cfg(target_os = "linux")]
const MAX_MEMORY_BYTES: u64 = 512 * 1024 * 1024;
const MAX_DURATION: Duration = Duration::from_secs(10);

/// The first `max_pages` pages of `pdf`, or `None` if it cannot be read or
/// takes too much to read.
pub async fn first_pages(pdf: &[u8], max_pages: usize) -> Option<FirstPages> {
    let _slot = decode_slot().await;

    tokio::time::timeout(MAX_DURATION, ask_worker(pdf, max_pages))
        .await
        .context("it took too long")
        .flatten()
        .inspect_err(|err| tracing::warn!("Cutting a PDF failed: {err:#}"))
        .ok()
}

async fn ask_worker(pdf: &[u8], max_pages: usize) -> anyhow::Result<FirstPages> {
    let mut worker = Command::new(std::env::current_exe()?)
        .arg(COMMAND)
        .arg(max_pages.to_string())
        // The worker reads a stranger's file, so it gets none of the secrets.
        .env_clear()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;

    // The worker answers only once it has read everything, so writing all of
    // the file first cannot block. Dropping its input marks the end.
    let mut input = worker.stdin.take().context("the worker has no input")?;
    input.write_all(pdf).await?;
    drop(input);

    let output = worker.wait_with_output().await?;
    anyhow::ensure!(output.status.success(), "{}", output.status);
    decode_answer(&output.stdout).context("the worker's answer is incomplete")
}

/// The worker: reads a PDF from its input and writes its first pages to its
/// output.
pub fn run(max_pages: Option<String>) -> anyhow::Result<()> {
    #[cfg(target_os = "linux")]
    limit_this_process()?;

    let max_pages = max_pages
        .context("The number of pages is missing")?
        .parse()?;
    let mut pdf = Vec::new();
    std::io::stdin().read_to_end(&mut pdf)?;

    let shown = pdf_pages::first_pages(pdf, max_pages).context("The PDF cannot be read")?;
    // Compressed objects are written out in full, so a cut PDF can outgrow
    // the one it came from.
    anyhow::ensure!(shown.bytes.len() <= MAX_PDF_BYTES, "The PDF grew too large");

    let mut output = std::io::stdout().lock();
    output.write_all(&encode_answer(&shown)?)?;
    output.flush()?;
    Ok(())
}

#[cfg(target_os = "linux")]
fn limit_this_process() -> anyhow::Result<()> {
    use rustix::process::{DumpableBehavior, Resource, Rlimit, set_dumpable_behavior, setrlimit};

    let limit = Some(MAX_MEMORY_BYTES);
    setrlimit(
        Resource::As,
        Rlimit {
            current: limit,
            maximum: limit,
        },
    )?;
    // Running out of memory aborts the process, and a core dump each time
    // would fill the host's disk with members' files.
    set_dumpable_behavior(DumpableBehavior::NotDumpable)?;
    Ok(())
}

/// The number of pages (four bytes, big-endian), whether some were cut (one
/// byte), and the PDF.
fn encode_answer(shown: &FirstPages) -> anyhow::Result<Vec<u8>> {
    let pages = u32::try_from(shown.pages)?.to_be_bytes();
    Ok([&pages[..], &[u8::from(shown.cut)], &shown.bytes].concat())
}

fn decode_answer(answer: &[u8]) -> Option<FirstPages> {
    let (pages, rest) = answer.split_first_chunk()?;
    let (cut, bytes) = rest.split_first()?;
    Some(FirstPages {
        bytes: bytes.to_vec(),
        pages: usize::try_from(u32::from_be_bytes(*pages)).ok()?,
        cut: *cut != 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_answer_arrives_as_it_was_sent() {
        let shown = FirstPages {
            bytes: b"%PDF-1.7".to_vec(),
            pages: 10,
            cut: true,
        };

        let answer = encode_answer(&shown).unwrap();

        assert_eq!(decode_answer(&answer), Some(shown));
        assert_eq!(decode_answer(&answer[..3]), None);
    }
}
