use std::sync::Arc;
use tokio::sync::Notify;

/// Wakes a background worker before its next interval, for work that is due
/// right away. Clones share the signal; it reaches this instance only, so the
/// worker's interval still covers changes made on others.
#[derive(Clone, Default)]
pub struct Wakeup(Arc<Notify>);

impl Wakeup {
    /// Call after the transaction that made the work due has committed, so
    /// the worker finds it.
    pub fn wake(&self) {
        self.0.notify_one();
    }

    pub async fn woken(&self) {
        self.0.notified().await;
    }
}
