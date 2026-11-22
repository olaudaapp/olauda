use flate2::read::GzDecoder;
use std::{io::Write, path::Path};
use tar::Archive;
use tempfile::NamedTempFile;
use tracing::info;

const DOWNLOAD_URL: &str = "https://download.maxmind.com/app/geoip_download";

/// Downloads the current GeoLite2 City database and puts it at `target_path`
/// in one step, so a lookup never reads a half-written file.
pub async fn download_and_extract_db(
    http: &reqwest::Client,
    license_key: &str,
    target_path: &Path,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let parent_dir = target_path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .to_path_buf();
    tokio::fs::create_dir_all(&parent_dir).await?;

    // The key travels in the query, so reqwest's errors, which name the URL,
    // are logged without it.
    let mut response = http
        .get(DOWNLOAD_URL)
        .query(&[
            ("edition_id", "GeoLite2-City"),
            ("license_key", license_key),
            ("suffix", "tar.gz"),
        ])
        .send()
        .await
        .map_err(reqwest::Error::without_url)?;

    if !response.status().is_success() {
        return Err(format!(
            "Failed to download from MaxMind: HTTP {}",
            response.status()
        )
        .into());
    }

    // The archive goes to disk as it arrives instead of being held in memory.
    let archive_file = tokio::task::spawn_blocking({
        let parent_dir = parent_dir.clone();
        move || NamedTempFile::new_in(parent_dir)
    })
    .await??;
    let mut archive_writer = tokio::fs::File::from_std(archive_file.reopen()?);
    let mut downloaded = 0usize;
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(reqwest::Error::without_url)?
    {
        tokio::io::AsyncWriteExt::write_all(&mut archive_writer, &chunk).await?;
        downloaded += chunk.len();
    }
    tokio::io::AsyncWriteExt::flush(&mut archive_writer).await?;
    drop(archive_writer);
    info!("Downloaded the MaxMind archive ({downloaded} bytes), extracting...");

    let target = target_path.to_path_buf();
    tokio::task::spawn_blocking(
        move || -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
            let mut database_file = NamedTempFile::new_in(&parent_dir)?;
            let mut archive = Archive::new(GzDecoder::new(archive_file.reopen()?));

            let mut found = false;
            for entry in archive.entries()? {
                let mut entry = entry?;
                if entry
                    .path()?
                    .to_string_lossy()
                    .ends_with("GeoLite2-City.mmdb")
                {
                    std::io::copy(&mut entry, &mut database_file)?;
                    found = true;
                    break;
                }
            }
            if !found {
                return Err(
                    "Could not find GeoLite2-City.mmdb in the downloaded MaxMind archive.".into(),
                );
            }

            database_file.flush()?;
            database_file.persist(&target)?;
            // The archive's temporary file is deleted as it goes out of scope.
            Ok(())
        },
    )
    .await??;

    info!("Database written to {}", target_path.display());
    Ok(())
}
