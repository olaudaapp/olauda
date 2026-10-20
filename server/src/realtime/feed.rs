use super::event::Event;
use axum::response::sse::{self, KeepAlive, Sse};
use futures_util::{Stream, stream};

/// The events one stream delivers.
pub trait Feed: Send + 'static {
    /// The next event, or `None` once the stream has to end.
    fn next(&mut self) -> impl Future<Output = Option<Event>> + Send;
}

/// Sends `feed` as server-sent events, one `Event` per message.
pub fn into_sse(feed: impl Feed) -> Sse<impl Stream<Item = Result<sse::Event, axum::Error>>> {
    let events = stream::unfold(feed, |mut feed| async move {
        let event = feed.next().await?;
        Some((sse::Event::default().json_data(event), feed))
    });

    Sse::new(events).keep_alive(KeepAlive::default())
}
