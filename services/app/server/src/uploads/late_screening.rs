//! Screens the files that Google Gemini gave no answer for when they were
//! uploaded. They are in use meanwhile, since an outage must not keep a class
//! from its worksheets. One that turns out to break the content policy is taken
//! out of everything and reported, and one that cannot be screened at all goes
//! to a superadmin in the end.

use super::scan::{self, PolicyVerdict};
use crate::{
    assets::{
        file_kind::{self, Signature},
        image::ImageEncoding,
        screening::{self, UnscreenedFile},
    },
    common::{cloudinary::Cloudinary, gemini::Gemini, wakeup::Wakeup},
    error::AppResult,
    realtime::event::publish,
    reports::{
        content,
        dto::ReportType,
        service::{AutomaticReport, ReportsService},
    },
    state::AppState,
};
use sqlx::PgPool;
use std::time::Duration;
use tokio::time::MissedTickBehavior;

const POLL_INTERVAL: Duration = Duration::from_secs(5 * 60);
/// How long Gemini may take to answer. After that it is the file it has
/// trouble with, which no outage explains any more.
const GIVE_UP_AFTER_DAYS: i32 = 3;

pub fn spawn(state: &AppState) {
    let worker = Worker {
        db: state.db.clone(),
        cloudinary: state.cloudinary.clone(),
        gemini: state.gemini.clone(),
        asset_sweep: state.asset_sweep.clone(),
    };

    tokio::spawn(async move {
        let mut interval = tokio::time::interval(POLL_INTERVAL);
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);

        loop {
            interval.tick().await;
            if let Err(e) = worker.screen_due().await {
                tracing::warn!("Screening files late failed: {e}");
            }
        }
    });
}

struct Worker {
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    asset_sweep: Wakeup,
}

/// What becomes of a file.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Outcome {
    Keep,
    /// `None` if nobody screened it.
    Report {
        score: Option<f64>,
    },
    Remove {
        score: f64,
    },
    TryAgain,
}

impl Outcome {
    fn of(verdict: PolicyVerdict, waiting_days: i32) -> Self {
        match verdict {
            PolicyVerdict::Allow => Self::Keep,
            PolicyVerdict::AutoReport { probability } => Self::Report {
                score: Some(probability),
            },
            PolicyVerdict::Block { probability } => Self::Remove { score: probability },
            PolicyVerdict::Unscreened if waiting_days >= GIVE_UP_AFTER_DAYS => {
                Self::Report { score: None }
            }
            PolicyVerdict::Unscreened => Self::TryAgain,
        }
    }
}

impl Worker {
    async fn screen_due(&self) -> AppResult<()> {
        while let Some(file) = screening::claim_next(&self.db).await? {
            let outcome = if file.group_declined {
                Outcome::Keep
            } else if file.uploader_allows {
                Outcome::of(self.verdict(&file).await, file.waiting_days)
            } else {
                // Otherwise taking back the permission would be a way around
                // the screening.
                Outcome::Report { score: None }
            };
            self.carry_out(&file, outcome).await?;
        }
        Ok(())
    }

    async fn verdict(&self, file: &UnscreenedFile) -> PolicyVerdict {
        let bytes = match self
            .cloudinary
            .download(&file.public_id, file.resource_type, &file.format)
            .await
        {
            Ok(bytes) => bytes,
            Err(e) => {
                tracing::warn!(asset = %file.id, "Downloading a file to screen failed: {e}");
                return PolicyVerdict::Unscreened;
            }
        };
        match file_kind::sniff(&bytes) {
            Some(Signature::Image) => {
                let encoding = if file.format == ImageEncoding::Png.extension() {
                    ImageEncoding::Png
                } else {
                    ImageEncoding::Jpeg
                };
                scan::scan_policy_only(&self.gemini, &bytes, encoding.mime_type()).await
            }
            Some(Signature::Pdf) => scan::scan_attachment_pdf(&self.gemini, &bytes).await.policy,
            _ => PolicyVerdict::Unscreened,
        }
    }

    async fn carry_out(&self, file: &UnscreenedFile, outcome: Outcome) -> AppResult<()> {
        let report = |score| AutomaticReport {
            asset_id: file.id,
            tenant_id: file.tenant_id,
            uploader: file.uploader,
            file_name: file.original_name.as_deref(),
            score,
        };
        let mut tx = self.db.begin().await?;
        let notices = match outcome {
            Outcome::TryAgain => return Ok(()),
            Outcome::Keep => Vec::new(),
            Outcome::Report { score } => {
                vec![ReportsService::file_automatic(&mut tx, report(score)).await?]
            }
            Outcome::Remove { score } => {
                // The report keeps the file for the superadmin to look at.
                let reported = ReportsService::file_automatic(&mut tx, report(Some(score))).await?;
                let removed = content::delete(&mut tx, ReportType::Media, file.id).await?;
                removed.into_iter().flatten().chain([reported]).collect()
            }
        };
        screening::finish(&mut tx, file.id).await?;
        publish(&mut *tx, notices).await?;
        tx.commit().await?;
        if matches!(outcome, Outcome::Remove { .. }) {
            self.asset_sweep.wake();
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_clear_violation_is_removed() {
        assert_eq!(
            Outcome::of(PolicyVerdict::Block { probability: 0.9 }, 0),
            Outcome::Remove { score: 0.9 }
        );
        assert_eq!(
            Outcome::of(PolicyVerdict::AutoReport { probability: 0.5 }, 0),
            Outcome::Report { score: Some(0.5) }
        );
        assert_eq!(Outcome::of(PolicyVerdict::Allow, 5), Outcome::Keep);
    }

    #[test]
    fn a_file_nobody_could_screen_goes_to_a_superadmin_in_the_end() {
        assert_eq!(
            Outcome::of(PolicyVerdict::Unscreened, GIVE_UP_AFTER_DAYS - 1),
            Outcome::TryAgain
        );
        assert_eq!(
            Outcome::of(PolicyVerdict::Unscreened, GIVE_UP_AFTER_DAYS),
            Outcome::Report { score: None }
        );
    }
}
