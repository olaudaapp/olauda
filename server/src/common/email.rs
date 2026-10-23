//! The email provider as the superadmin overview sees it. The emails
//! themselves are about signing in and are sent by the authorization server.

mod stats;

pub use stats::{EmailActivity, EmailQuota, EmailStatsError};

use resend_rs::Resend;

#[derive(Clone)]
pub struct EmailService {
    resend: Option<Resend>,
}

impl EmailService {
    /// Without a key the overview reports the provider as not set up.
    pub fn new(api_key: &str) -> Self {
        Self {
            resend: (!api_key.is_empty()).then(|| Resend::new(api_key)),
        }
    }
}
