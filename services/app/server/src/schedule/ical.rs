//! Calendars in the iCalendar format (RFC 5545) that calendar apps
//! subscribe to. Times are written in UTC, which every app reads the same
//! way without a time zone definition of its own in the file.

use chrono::{DateTime, Days, NaiveDate, Utc};

/// How often a subscribing app should fetch the calendar again; most apps
/// keep their own, longer interval anyway.
const REFRESH_INTERVAL: &str = "PT1H";

/// RFC 5545 limits content lines to 75 octets; longer ones continue on the
/// next line after a space.
const MAX_LINE_OCTETS: usize = 75;

pub struct Calendar {
    pub name: String,
    /// The IANA time zone the events belong to, as a hint for apps that
    /// show it.
    pub time_zone: String,
    pub events: Vec<Event>,
}

pub struct Event {
    /// Stays the same for the same event on every fetch, so apps update it
    /// rather than adding it again.
    pub uid: String,
    pub when: EventTime,
    pub summary: String,
    pub location: Option<String>,
    pub description: Option<String>,
    pub cancelled: bool,
    /// Whether the event keeps the time busy; holidays and cancelled lessons
    /// leave it free.
    pub busy: bool,
}

pub enum EventTime {
    Timed {
        starts: DateTime<Utc>,
        ends: DateTime<Utc>,
    },
    /// From the first to the last day, both included.
    AllDay { first: NaiveDate, last: NaiveDate },
}

impl Calendar {
    /// The calendar as an iCalendar file, `stamp` being when it was written.
    pub fn render(&self, stamp: DateTime<Utc>) -> String {
        let mut out = String::new();
        let mut line = |text: &str| push_line(&mut out, text);

        line("BEGIN:VCALENDAR");
        line("VERSION:2.0");
        line("PRODID:-//Olauda//Schedule//EN");
        line("CALSCALE:GREGORIAN");
        line("METHOD:PUBLISH");
        line(&format!("X-WR-CALNAME:{}", escape_text(&self.name)));
        line(&format!("NAME:{}", escape_text(&self.name)));
        line(&format!("X-WR-TIMEZONE:{}", escape_text(&self.time_zone)));
        line(&format!(
            "REFRESH-INTERVAL;VALUE=DURATION:{REFRESH_INTERVAL}"
        ));
        line(&format!("X-PUBLISHED-TTL:{REFRESH_INTERVAL}"));

        let stamp = utc_stamp(stamp);
        for event in &self.events {
            line("BEGIN:VEVENT");
            line(&format!("UID:{}", escape_text(&event.uid)));
            line(&format!("DTSTAMP:{stamp}"));
            match event.when {
                EventTime::Timed { starts, ends } => {
                    line(&format!("DTSTART:{}", utc_stamp(starts)));
                    line(&format!("DTEND:{}", utc_stamp(ends)));
                }
                EventTime::AllDay { first, last } => {
                    // The end of an all-day event is the day after it.
                    let after = last.checked_add_days(Days::new(1)).unwrap_or(last);
                    line(&format!("DTSTART;VALUE=DATE:{}", day_stamp(first)));
                    line(&format!("DTEND;VALUE=DATE:{}", day_stamp(after)));
                }
            }
            line(&format!("SUMMARY:{}", escape_text(&event.summary)));
            if let Some(location) = &event.location {
                line(&format!("LOCATION:{}", escape_text(location)));
            }
            if let Some(description) = &event.description {
                line(&format!("DESCRIPTION:{}", escape_text(description)));
            }
            line(if event.cancelled {
                "STATUS:CANCELLED"
            } else {
                "STATUS:CONFIRMED"
            });
            line(if event.busy {
                "TRANSP:OPAQUE"
            } else {
                "TRANSP:TRANSPARENT"
            });
            line("END:VEVENT");
        }

        line("END:VCALENDAR");
        out
    }
}

fn utc_stamp(at: DateTime<Utc>) -> String {
    at.format("%Y%m%dT%H%M%SZ").to_string()
}

fn day_stamp(day: NaiveDate) -> String {
    day.format("%Y%m%d").to_string()
}

/// Escapes what RFC 5545 gives a meaning in a text value; line breaks
/// become `\n`, other control characters are dropped.
fn escape_text(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '\\' => escaped.push_str("\\\\"),
            ';' => escaped.push_str("\\;"),
            ',' => escaped.push_str("\\,"),
            '\n' => escaped.push_str("\\n"),
            c if c.is_control() => {}
            c => escaped.push(c),
        }
    }
    escaped
}

/// Writes one content line, folded so no physical line exceeds the limit
/// and no character is split, ended with CRLF.
fn push_line(out: &mut String, line: &str) {
    let mut octets = 0;
    for c in line.chars() {
        // A continuation line starts with a space, which counts too.
        if octets + c.len_utf8() > MAX_LINE_OCTETS {
            out.push_str("\r\n ");
            octets = 1;
        }
        out.push(c);
        octets += c.len_utf8();
    }
    out.push_str("\r\n");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(text: &str) -> DateTime<Utc> {
        text.parse().unwrap()
    }

    fn unfolded(ics: &str) -> String {
        ics.replace("\r\n ", "")
    }

    fn calendar(events: Vec<Event>) -> Calendar {
        Calendar {
            name: "10b".to_owned(),
            time_zone: "Europe/Berlin".to_owned(),
            events,
        }
    }

    fn lesson() -> Event {
        Event {
            uid: "lesson-20261214@olauda.com".to_owned(),
            when: EventTime::Timed {
                starts: at("2026-12-14T07:00:00Z"),
                ends: at("2026-12-14T07:45:00Z"),
            },
            summary: "Math".to_owned(),
            location: Some("A101".to_owned()),
            description: None,
            cancelled: false,
            busy: true,
        }
    }

    #[test]
    fn a_lesson_is_an_event_in_utc() {
        let ics = calendar(vec![lesson()]).render(at("2026-12-12T10:00:00Z"));

        assert!(ics.starts_with("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
        assert!(ics.ends_with("END:VCALENDAR\r\n"));
        for expected in [
            "UID:lesson-20261214@olauda.com",
            "DTSTAMP:20261212T100000Z",
            "DTSTART:20261214T070000Z",
            "DTEND:20261214T074500Z",
            "SUMMARY:Math",
            "LOCATION:A101",
            "STATUS:CONFIRMED",
            "TRANSP:OPAQUE",
        ] {
            assert!(ics.contains(&format!("\r\n{expected}\r\n")), "{expected}");
        }
        assert!(!ics.contains("DESCRIPTION"));
    }

    #[test]
    fn an_all_day_event_ends_the_day_after_its_last() {
        let holiday = Event {
            uid: "holiday@olauda.com".to_owned(),
            when: EventTime::AllDay {
                first: "2026-12-21".parse().unwrap(),
                last: "2027-01-02".parse().unwrap(),
            },
            summary: "Christmas break".to_owned(),
            location: None,
            description: None,
            cancelled: false,
            busy: false,
        };
        let ics = calendar(vec![holiday]).render(at("2026-12-12T10:00:00Z"));

        assert!(ics.contains("\r\nDTSTART;VALUE=DATE:20261221\r\n"));
        assert!(ics.contains("\r\nDTEND;VALUE=DATE:20270103\r\n"));
        assert!(ics.contains("\r\nTRANSP:TRANSPARENT\r\n"));
    }

    #[test]
    fn a_cancelled_lesson_says_so_and_leaves_the_time_free() {
        let cancelled = Event {
            cancelled: true,
            busy: false,
            ..lesson()
        };
        let ics = calendar(vec![cancelled]).render(at("2026-12-12T10:00:00Z"));

        assert!(ics.contains("\r\nSTATUS:CANCELLED\r\n"));
        assert!(ics.contains("\r\nTRANSP:TRANSPARENT\r\n"));
    }

    #[test]
    fn text_is_escaped() {
        assert_eq!(
            escape_text("Bio, Chemie; Physik\\AG\nRaum 3\u{7}"),
            "Bio\\, Chemie\\; Physik\\\\AG\\nRaum 3"
        );
    }

    #[test]
    fn long_lines_fold_without_splitting_a_character() {
        let event = Event {
            summary: "ü".repeat(100),
            ..lesson()
        };
        let ics = calendar(vec![event]).render(at("2026-12-12T10:00:00Z"));

        assert!(ics.split("\r\n").all(|line| line.len() <= MAX_LINE_OCTETS));
        assert!(unfolded(&ics).contains(&format!("\r\nSUMMARY:{}\r\n", "ü".repeat(100))));
    }
}
