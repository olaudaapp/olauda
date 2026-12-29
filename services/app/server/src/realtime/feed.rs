use super::event::Event;
use axum::{
    body::Body,
    http::header,
    response::{IntoResponse, Response},
};
use futures_util::{Stream, StreamExt, stream};
use serde::Serialize;
use std::{convert::Infallible, time::Duration};

/// The content type of every stream: one JSON value per line (NDJSON), read with
/// `fetch` on every platform.
pub const STREAM_CONTENT_TYPE: &str = "application/x-ndjson";

/// Proxies and load balancers close connections that stay silent for long,
/// so an empty line goes out when nothing else did for this long.
const KEEP_ALIVE: Duration = Duration::from_secs(15);

/// The events one stream delivers.
pub trait Feed: Send + 'static {
    /// The next event, or `None` once the stream has to end.
    fn next(&mut self) -> impl Future<Output = Option<Event>> + Send;
}

/// Sends `feed` as one JSON line per event until the feed ends.
pub fn into_stream(feed: impl Feed) -> Response {
    ndjson_response(stream::unfold(feed, |mut feed| async move {
        Some((feed.next().await?, feed))
    }))
}

/// Sends each value as one JSON line, with empty lines in between to keep the
/// connection alive, until there are no more.
pub fn ndjson_response<T: Serialize>(values: impl Stream<Item = T> + Send + 'static) -> Response {
    // `None` marks the end of the values, after which the keep-alive stops too.
    let lines = values
        .map(|value| Some(json_line(&value)))
        .chain(stream::iter([None]));

    let start = tokio::time::Instant::now() + KEEP_ALIVE;
    let keep_alive = stream::unfold(
        tokio::time::interval_at(start, KEEP_ALIVE),
        |mut ticks| async move {
            ticks.tick().await;
            Some((Some(String::from("\n")), ticks))
        },
    );

    // The values stay polled as one stream, so none is ever dropped half-read
    // when a keep-alive goes out.
    let body = stream::select(lines, keep_alive)
        .take_while(|line| std::future::ready(line.is_some()))
        .filter_map(|line| std::future::ready(line.map(Ok::<_, Infallible>)));

    (
        [
            (header::CONTENT_TYPE, STREAM_CONTENT_TYPE),
            (header::CACHE_CONTROL, "no-store"),
            // Tells proxies that buffer by default to pass every line on.
            (header::HeaderName::from_static("x-accel-buffering"), "no"),
        ],
        Body::from_stream(body),
    )
        .into_response()
}

fn json_line(value: &impl Serialize) -> String {
    let mut line = serde_json::to_string(value).unwrap_or_default();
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
