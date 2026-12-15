//! What a schedule change made of one lesson, in the words of the app's
//! schedule (`schedule.period`, `schedule.cancelled`, `schedule.room_change`).

use crate::{agents::subject_names::SubjectNames, common::locale::Locale};
use chrono::{Datelike, Days, NaiveDate};

/// A lesson of one week, as its change turns it out when the notification
/// is sent.
#[derive(Debug, Clone, PartialEq)]
pub struct LessonChange<'a> {
    /// The stored name of the subject the timetable plans.
    pub subject: &'a str,
    pub date: NaiveDate,
    pub period: i32,
    pub outcome: Outcome<'a>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Outcome<'a> {
    /// The change was deleted.
    AsPlanned,
    Cancelled,
    Changed {
        subject: Option<&'a str>,
        room: Option<&'a str>,
        moved_to: Option<(NaiveDate, i32)>,
    },
}

/// The lesson as the timetable plans it, in the week of the change.
pub struct Planned<'a> {
    pub week_start: NaiveDate,
    pub weekday: i32,
    pub period: i32,
    pub subject: &'a str,
}

/// The lesson's change in that week, if it still has one.
pub struct Change<'a> {
    /// Stored as text, while lessons name their day by number.
    pub weekday: Option<&'a str>,
    pub period: Option<i32>,
    pub subject: Option<&'a str>,
    pub room: Option<&'a str>,
    pub cancelled: bool,
}

impl<'a> LessonChange<'a> {
    pub fn of(planned: Planned<'a>, change: Option<Change<'a>>) -> Option<Self> {
        let date = day_of_week(planned.week_start, planned.weekday)?;
        let outcome = match change {
            None => Outcome::AsPlanned,
            Some(change) if change.cancelled => Outcome::Cancelled,
            Some(change) => {
                let weekday = change
                    .weekday
                    .and_then(|day| day.parse().ok())
                    .unwrap_or(planned.weekday);
                let period = change.period.unwrap_or(planned.period);
                let moved_to = (weekday, period) != (planned.weekday, planned.period);
                Outcome::Changed {
                    subject: change.subject.filter(|subject| !subject.is_empty()),
                    room: change.room.filter(|room| !room.is_empty()),
                    moved_to: moved_to
                        .then(|| Some((day_of_week(planned.week_start, weekday)?, period)))
                        .flatten(),
                }
            }
        };
        Some(Self {
            subject: planned.subject,
            date,
            period: planned.period,
            outcome,
        })
    }

    pub fn message(&self, locale: Locale) -> String {
        let names = SubjectNames::new(locale);
        let lesson = format!(
            "{}, {}, {}",
            names.subject(self.subject),
            day(locale, self.date),
            period(locale, self.period)
        );
        let outcome = match &self.outcome {
            Outcome::AsPlanned => as_planned(locale).to_owned(),
            Outcome::Cancelled => cancelled(locale).to_owned(),
            Outcome::Changed {
                subject,
                room,
                moved_to,
            } => {
                let parts: Vec<String> = [
                    subject.map(|subject| instead(locale, &names.subject(subject))),
                    room.map(|room| in_room(locale, room)),
                    moved_to.map(|(date, slot)| {
                        moved(locale, &day(locale, date), &period(locale, slot))
                    }),
                ]
                .into_iter()
                .flatten()
                .collect();
                // A change of nothing but the lesson's length.
                if parts.is_empty() {
                    changed(locale).to_owned()
                } else {
                    parts.join(", ")
                }
            }
        };
        let colon = if locale == Locale::Fr { "\u{a0}:" } else { ":" };
        format!("{lesson}{colon} {outcome}.")
    }
}

/// Weekdays count from 1 for Monday, like the timetable's.
fn day_of_week(week_start: NaiveDate, weekday: i32) -> Option<NaiveDate> {
    let offset = u64::try_from(weekday.checked_sub(1)?)
        .ok()
        .filter(|days| *days < 7)?;
    week_start.checked_add_days(Days::new(offset))
}

fn day(locale: Locale, date: NaiveDate) -> String {
    let weekday = date.weekday().num_days_from_monday() as usize;
    let (d, m) = (date.day(), date.month());
    match locale {
        Locale::De => {
            let names = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."];
            format!("{} {d}.{m}.", names[weekday])
        }
        Locale::En => {
            let names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
            let months = [
                "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
            ];
            format!("{} {} {d}", names[weekday], months[date.month0() as usize])
        }
        Locale::Es => {
            let names = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
            format!("{} {d}/{m}", names[weekday])
        }
        Locale::Fr => {
            let names = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
            format!("{} {d}/{m}", names[weekday])
        }
        Locale::Tr => {
            let names = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
            format!("{} {d}.{m}", names[weekday])
        }
    }
}

fn period(locale: Locale, slot: i32) -> String {
    match locale {
        Locale::De => format!("{slot}. Stunde"),
        Locale::En => format!("period {slot}"),
        Locale::Es => format!("hora {slot}"),
        Locale::Fr => format!("heure {slot}"),
        Locale::Tr => format!("{slot}. ders saati"),
    }
}

fn cancelled(locale: Locale) -> &'static str {
    match locale {
        Locale::De => "fällt aus",
        Locale::En => "canceled",
        Locale::Es => "cancelada",
        Locale::Fr => "annulée",
        Locale::Tr => "iptal edildi",
    }
}

fn as_planned(locale: Locale) -> &'static str {
    match locale {
        Locale::De => "wieder wie geplant",
        Locale::En => "as planned again",
        Locale::Es => "otra vez según lo previsto",
        Locale::Fr => "de nouveau comme prévu",
        Locale::Tr => "yeniden planlandığı gibi",
    }
}

fn changed(locale: Locale) -> &'static str {
    match locale {
        Locale::De => "geändert",
        Locale::En => "changed",
        Locale::Es => "cambió",
        Locale::Fr => "modifiée",
        Locale::Tr => "değişti",
    }
}

fn instead(locale: Locale, subject: &str) -> String {
    match locale {
        Locale::De => format!("stattdessen {subject}"),
        Locale::En => format!("{subject} instead"),
        Locale::Es => format!("{subject} en su lugar"),
        Locale::Fr => format!("{subject} à la place"),
        Locale::Tr => format!("yerine {subject}"),
    }
}

fn in_room(locale: Locale, room: &str) -> String {
    match locale {
        Locale::De => format!("Raum {room}"),
        Locale::En => format!("room {room}"),
        Locale::Es => format!("salón {room}"),
        Locale::Fr => format!("salle {room}"),
        Locale::Tr => format!("derslik {room}"),
    }
}

fn moved(locale: Locale, day: &str, period: &str) -> String {
    match locale {
        Locale::De => format!("verlegt auf {day}, {period}"),
        Locale::En => format!("moved to {day}, {period}"),
        Locale::Es => format!("pasa al {day}, {period}"),
        Locale::Fr => format!("déplacée au {day}, {period}"),
        Locale::Tr => format!("{day}, {period} yapılacak"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monday() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 14).unwrap()
    }

    fn planned() -> Planned<'static> {
        Planned {
            week_start: monday(),
            weekday: 2,
            period: 3,
            subject: "math",
        }
    }

    fn change() -> Change<'static> {
        Change {
            weekday: None,
            period: None,
            subject: None,
            room: None,
            cancelled: false,
        }
    }

    fn message(change: Option<Change<'static>>, locale: Locale) -> String {
        LessonChange::of(planned(), change).unwrap().message(locale)
    }

    #[test]
    fn a_cancelled_lesson_names_its_subject_day_and_period() {
        let cancelled = || {
            Some(Change {
                cancelled: true,
                room: Some("B12"),
                ..change()
            })
        };
        assert_eq!(
            message(cancelled(), Locale::En),
            "Math, Tue Dec 15, period 3: canceled."
        );
        assert_eq!(
            message(cancelled(), Locale::De),
            "Mathe, Di. 15.12., 3. Stunde: fällt aus."
        );
        assert_eq!(
            message(cancelled(), Locale::Fr),
            "Maths, mar. 15/12, heure 3\u{a0}: annulée."
        );
    }

    #[test]
    fn a_change_lists_the_new_subject_room_and_time() {
        let moved = Some(Change {
            weekday: Some("4"),
            period: Some(5),
            subject: Some("english"),
            room: Some("B12"),
            ..change()
        });
        assert_eq!(
            message(moved, Locale::En),
            "Math, Tue Dec 15, period 3: English instead, room B12, moved to Thu Dec 17, period 5."
        );
        let room = Some(Change {
            room: Some("B12"),
            weekday: Some("2"),
            ..change()
        });
        assert_eq!(
            message(room, Locale::De),
            "Mathe, Di. 15.12., 3. Stunde: Raum B12."
        );
    }

    #[test]
    fn a_deleted_change_or_one_of_only_the_length_still_says_something() {
        assert_eq!(
            message(None, Locale::En),
            "Math, Tue Dec 15, period 3: as planned again."
        );
        let empty = Some(Change {
            subject: Some(""),
            room: Some(""),
            ..change()
        });
        assert_eq!(
            message(empty, Locale::En),
            "Math, Tue Dec 15, period 3: changed."
        );
    }

    #[test]
    fn a_weekday_outside_the_week_is_not_described() {
        let outside = Planned {
            weekday: 0,
            ..planned()
        };
        assert_eq!(LessonChange::of(outside, None), None);
        let moved = LessonChange::of(
            Planned {
                weekday: 1,
                ..planned()
            },
            Some(Change {
                weekday: Some("9"),
                ..change()
            }),
        )
        .unwrap();
        assert_eq!(
            moved.outcome,
            Outcome::Changed {
                subject: None,
                room: None,
                moved_to: None
            }
        );
    }
}
