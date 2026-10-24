use super::event::Event;
use axum::{
    body::Body,
    http::header,
    response::{IntoResponse, Response},
};
use futures_util::{StreamExt, stream};
use std::{convert::Infallible, time::Duration};

/// The content type of every live update stream: one JSON `Event` per line
/// (NDJSON), read with `fetch` on every platform.
pub const STREAM_CONTENT_TYPE: &str = "application/x-ndjson";

/// Proxies and load balancers close connections that stay silent for long,
/// so an empty line goes out when nothing else did for this long.
const KEEP_ALIVE: Duration = Duration::from_secs(15);

/// The events one stream delivers.
pub trait Feed: Send + 'static {
    /// The next event, or `None` once the stream has to end.
    fn next(&mut self) -> impl Future<Output = Option<Event>> + Send;
}

/// Sends `feed` as one JSON line per event, with empty lines in between to
/// keep the connection alive, until the feed ends.
pub fn into_stream(feed: impl Feed) -> Response {
    // `None` marks the feed's end, after which the keep-alive stops too.
    let events = stream::unfold(feed, |mut feed| async move {
        let event = feed.next().await?;
        Some((Some(event_line(&event)), feed))
    })
    .chain(stream::iter([None]));

    let start = tokio::time::Instant::now() + KEEP_ALIVE;
    let keep_alive = stream::unfold(
        tokio::time::interval_at(start, KEEP_ALIVE),
        |mut ticks| async move {
            ticks.tick().await;
            Some((Some(String::from("\n")), ticks))
        },
    );

    // The events stay polled as one stream, so no event is ever dropped
    // half-read when a keep-alive goes out.
    let lines = stream::select(events, keep_alive)
        .take_while(|line| std::future::ready(line.is_some()))
        .filter_map(|line| std::future::ready(line.map(Ok::<_, Infallible>)));

    (
        [
            (header::CONTENT_TYPE, STREAM_CONTENT_TYPE),
            (header::CACHE_CONTROL, "no-store"),
            // Tells proxies that buffer by default to pass every line on.
            (header::HeaderName::from_static("x-accel-buffering"), "no"),
        ],
        Body::from_stream(lines),
    )
        .into_response()
}

fn event_line(event: &Event) -> String {
    let mut line = serde_json::to_string(event).unwrap_or_default();
    line.push('\n');
    line
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::realtime::event::Event;

    struct Twice(u8);

    impl Feed for Twice {
        async fn next(&mut self) -> Option<Event> {
            (self.0 < 2).then(|| {
                self.0 += 1;
                Event::Resync
            })
        }
    }

    #[tokio::test]
    async fn each_event_is_one_json_line_and_the_stream_ends_with_the_feed() {
        let response = into_stream(Twice(0));
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            STREAM_CONTENT_TYPE
        );

        let body = axum::body::to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap();
        let text = std::str::from_utf8(&body).unwrap();
        let resync = serde_json::to_string(&Event::Resync).unwrap();
        assert_eq!(text, format!("{resync}\n{resync}\n"));
    }
}
