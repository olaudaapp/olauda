//! What a schedule change made of one lesson, said as briefly as the
//! notification allows: the subject, when it is, and the one thing that
//! matters most. Tapping it opens the schedule with the rest.

use crate::{
    agents::subject_names::SubjectNames, common::locale::Locale, group::dto::ScheduleConfigDto,
    schedule::timetable::lesson_span,
};
use chrono::{Datelike, Days, NaiveDate, NaiveDateTime};

/// When a lesson takes place: its day and its periods.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Slot {
    pub date: NaiveDate,
    pub period: i32,
    pub periods: i32,
}

impl Slot {
    /// Once its last period ended; once its day passed where the group's
    /// periods have no readable times.
    fn is_over(self, now: NaiveDateTime, config: &ScheduleConfigDto) -> bool {
        let weekday = i32::try_from(self.date.weekday().number_from_monday()).unwrap_or(0);
        match lesson_span(config, weekday, self.period, self.periods) {
            Some((_, ends)) => self.date.and_time(ends) <= now,
            None => self.date < now.date(),
        }
    }
}

/// A lesson of one week, as its change turns it out when the notification
/// is sent.
#[derive(Debug, Clone, PartialEq)]
pub struct LessonChange<'a> {
    /// The stored name of the subject the timetable plans.
    pub subject: &'a str,
    pub planned: Slot,
    pub outcome: Outcome<'a>,
}

/// The most important part of the change; the app shows the rest.
#[derive(Debug, Clone, PartialEq)]
pub enum Outcome<'a> {
    /// The change was deleted.
    AsPlanned,
    Cancelled,
    Replaced(&'a str),
    Moved(Slot),
    Room(&'a str),
    /// Nothing that can be named.
    Changed,
}

/// The lesson as the timetable plans it, in the week of the change.
pub struct Planned<'a> {
    pub week_start: NaiveDate,
    pub weekday: i32,
    pub period: i32,
    pub periods: i32,
    pub subject: &'a str,
}

/// The lesson's change in that week, if it still has one.
pub struct Change<'a> {
    /// Stored as text, while lessons name their day by number.
    pub weekday: Option<&'a str>,
    pub period: Option<i32>,
    pub periods: Option<i32>,
    pub subject: Option<&'a str>,
    pub room: Option<&'a str>,
    pub cancelled: bool,
}

impl<'a> LessonChange<'a> {
    pub fn of(planned: Planned<'a>, change: Option<Change<'a>>) -> Option<Self> {
        let slot = Slot {
            date: day_of_week(planned.week_start, planned.weekday)?,
            period: planned.period,
            periods: planned.periods.max(1),
        };
        let outcome = match change {
            None => Outcome::AsPlanned,
            Some(change) => {
                let weekday = change.weekday.and_then(|day| day.parse().ok());
                let moved = Slot {
                    date: weekday
                        .and_then(|day| day_of_week(planned.week_start, day))
                        .unwrap_or(slot.date),
                    period: change.period.unwrap_or(slot.period),
                    periods: change.periods.unwrap_or(slot.periods).max(1),
                };
                let subject = change.subject.filter(|subject| !subject.is_empty());
                let room = change.room.filter(|room| !room.is_empty());
                if change.cancelled {
                    Outcome::Cancelled
                } else if let Some(subject) = subject {
                    Outcome::Replaced(subject)
                } else if moved != slot {
                    Outcome::Moved(moved)
                } else if let Some(room) = room {
                    Outcome::Room(room)
                } else {
                    Outcome::Changed
                }
            }
        };
        Some(Self {
            subject: planned.subject,
            planned: slot,
            outcome,
        })
    }

    /// Whether the lesson already took place, where it was moved to as well.
    pub fn is_over(&self, now: NaiveDateTime, config: &ScheduleConfigDto) -> bool {
        self.planned.is_over(now, config)
            && match self.outcome {
                Outcome::Moved(moved) => moved.is_over(now, config),
                _ => true,
            }
    }

    pub fn message(&self, locale: Locale, today: NaiveDate) -> String {
        let names = SubjectNames::new(locale);
        let lesson = format!(
            "{} {} ({})",
            names.subject(self.subject),
            when(locale, self.planned.date, today),
            periods(locale, self.planned)
        );
        match self.outcome {
            Outcome::AsPlanned => as_planned(locale, &lesson),
            Outcome::Cancelled => cancelled(locale, &lesson),
            Outcome::Replaced(subject) => replaced(locale, &lesson, &names.subject(subject)),
            Outcome::Moved(moved) => {
                let day = (moved.date != self.planned.date).then(|| day(locale, moved.date, today));
                now_in(locale, &lesson, day.as_deref(), moved)
            }
            Outcome::Room(room) => in_room(locale, &lesson, room),
            Outcome::Changed => changed(locale, &lesson),
        }
    }
}

/// Weekdays count from 1 for Monday, like the timetable's.
fn day_of_week(week_start: NaiveDate, weekday: i32) -> Option<NaiveDate> {
    let offset = u64::try_from(weekday.checked_sub(1)?)
        .ok()
        .filter(|days| *days < 7)?;
    week_start.checked_add_days(Days::new(offset))
}

/// The day as said within the coming week: today, tomorrow or its weekday.
enum Day {
    Today,
    Tomorrow,
    Weekday(usize),
}

impl Day {
    fn of(date: NaiveDate, today: NaiveDate) -> Self {
        match (date - today).num_days() {
            0 => Self::Today,
            1 => Self::Tomorrow,
            _ => Self::Weekday(date.weekday().num_days_from_monday() as usize),
        }
    }
}

/// How far a lesson's date is: a day of the coming week, then weeks.
fn when(locale: Locale, date: NaiveDate, today: NaiveDate) -> String {
    let weeks = (monday_of(date) - monday_of(today)).num_weeks();
    if (date - today).num_days() < 7 || weeks < 1 {
        return day(locale, date, today);
    }
    match (locale, weeks) {
        (Locale::De, 1) => "nächste Woche".to_owned(),
        (Locale::En, 1) => "next week".to_owned(),
        (Locale::Es, 1) => "la próxima semana".to_owned(),
        (Locale::Fr, 1) => "la semaine prochaine".to_owned(),
        (Locale::Tr, 1) => "gelecek hafta".to_owned(),
        (Locale::De, _) => format!("in {weeks} Wochen"),
        (Locale::En, _) => format!("in {weeks} weeks"),
        (Locale::Es, _) => format!("en {weeks} semanas"),
        (Locale::Fr, _) => format!("dans {weeks} semaines"),
        (Locale::Tr, _) => format!("{weeks} hafta sonra"),
    }
}

fn monday_of(date: NaiveDate) -> NaiveDate {
    date - Days::new(u64::from(date.weekday().num_days_from_monday()))
}

fn day(locale: Locale, date: NaiveDate, today: NaiveDate) -> String {
    match (locale, Day::of(date, today)) {
        (Locale::De, Day::Today) => "heute".to_owned(),
        (Locale::En, Day::Today) => "today".to_owned(),
        (Locale::Es, Day::Today) => "hoy".to_owned(),
        (Locale::Fr, Day::Today) => "aujourd’hui".to_owned(),
        (Locale::Tr, Day::Today) => "bugün".to_owned(),
        (Locale::De, Day::Tomorrow) => "morgen".to_owned(),
        (Locale::En, Day::Tomorrow) => "tomorrow".to_owned(),
        (Locale::Es, Day::Tomorrow) => "mañana".to_owned(),
        (Locale::Fr, Day::Tomorrow) => "demain".to_owned(),
        (Locale::Tr, Day::Tomorrow) => "yarın".to_owned(),
        (Locale::De, Day::Weekday(day)) => format!(
            "am {}",
            [
                "Montag",
                "Dienstag",
                "Mittwoch",
                "Donnerstag",
                "Freitag",
                "Samstag",
                "Sonntag"
            ][day]
        ),
        (Locale::En, Day::Weekday(day)) => format!(
            "on {}",
            [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday"
            ][day]
        ),
        (Locale::Es, Day::Weekday(day)) => format!(
            "el {}",
            [
                "lunes",
                "martes",
                "miércoles",
                "jueves",
                "viernes",
                "sábado",
                "domingo"
            ][day]
        ),
        (Locale::Fr, Day::Weekday(day)) => [
            "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche",
        ][day]
            .to_owned(),
        (Locale::Tr, Day::Weekday(day)) => format!(
            "{} günü",
            [
                "pazartesi",
                "salı",
                "çarşamba",
                "perşembe",
                "cuma",
                "cumartesi",
                "pazar"
            ][day]
        ),
    }
}

/// `3`, a double period `3/4`, longer ones `3–5`; German and Turkish count
/// with ordinals (`3./4.`).
fn period_numbers(slot: Slot, ordinal: bool) -> String {
    let dot = if ordinal { "." } else { "" };
    let (first, last) = (slot.period, slot.period + slot.periods - 1);
    match slot.periods {
        1 => format!("{first}{dot}"),
        2 => format!("{first}{dot}/{last}{dot}"),
        _ => format!("{first}{dot}–{last}{dot}"),
    }
}

fn periods(locale: Locale, slot: Slot) -> String {
    match locale {
        Locale::De => format!("{} Stunde", period_numbers(slot, true)),
        Locale::En => format!("period {}", period_numbers(slot, false)),
        Locale::Es => format!("hora {}", period_numbers(slot, false)),
        Locale::Fr => format!("heure {}", period_numbers(slot, false)),
        Locale::Tr => format!("{} ders saati", period_numbers(slot, true)),
    }
}

fn cancelled(locale: Locale, lesson: &str) -> String {
    match locale {
        Locale::De => format!("{lesson} fällt aus."),
        Locale::En => format!("{lesson} is canceled."),
        Locale::Es => format!("{lesson} se cancela."),
        Locale::Fr => format!("{lesson} n’a pas lieu."),
        Locale::Tr => format!("{lesson} iptal edildi."),
    }
}

fn as_planned(locale: Locale, lesson: &str) -> String {
    match locale {
        Locale::De => format!("{lesson} findet wieder wie geplant statt."),
        Locale::En => format!("{lesson} takes place as planned again."),
        Locale::Es => format!("{lesson} vuelve a dictarse según lo previsto."),
        Locale::Fr => format!("{lesson} a de nouveau lieu comme prévu."),
        Locale::Tr => format!("{lesson} yeniden planlandığı gibi yapılıyor."),
    }
}

fn replaced(locale: Locale, lesson: &str, subject: &str) -> String {
    match locale {
        Locale::De => format!("{lesson} wird durch {subject} ersetzt."),
        Locale::En => format!("{lesson} is replaced by {subject}."),
        Locale::Es => format!("{lesson} se reemplaza por {subject}."),
        Locale::Fr => format!("{lesson}\u{a0}: {subject} à la place."),
        Locale::Tr => format!("{lesson} yerine {subject}."),
    }
}

/// The new time, its day named only when the lesson changes days.
fn now_in(locale: Locale, lesson: &str, day: Option<&str>, slot: Slot) -> String {
    let day = day.map(|day| format!("{day} ")).unwrap_or_default();
    match locale {
        Locale::De => format!(
            "{lesson} ist jetzt {day}in der {} Stunde.",
            period_numbers(slot, true)
        ),
        Locale::En => format!(
            "{lesson} is now {day}in period {}.",
            period_numbers(slot, false)
        ),
        Locale::Es => format!(
            "{lesson} ahora es {day}en la hora {}.",
            period_numbers(slot, false)
        ),
        Locale::Fr => format!(
            "{lesson} a maintenant lieu {day}à l’heure {}.",
            period_numbers(slot, false)
        ),
        Locale::Tr => format!(
            "{lesson} artık {day}{} ders saatinde.",
            period_numbers(slot, true)
        ),
    }
}

fn in_room(locale: Locale, lesson: &str, room: &str) -> String {
    match locale {
        Locale::De => format!("{lesson} ist in Raum {room}."),
        Locale::En => format!("{lesson} is in room {room}."),
        Locale::Es => format!("{lesson} es en el salón {room}."),
        Locale::Fr => format!("{lesson} a lieu en salle {room}."),
        Locale::Tr => format!("{lesson} {room} dersliğinde."),
    }
}

fn changed(locale: Locale, lesson: &str) -> String {
    match locale {
        Locale::De => format!("{lesson} wurde geändert."),
        Locale::En => format!("{lesson} changed."),
        Locale::Es => format!("{lesson} cambió."),
        Locale::Fr => format!("{lesson} a changé."),
        Locale::Tr => format!("{lesson} değişti."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveTime;
    use std::collections::BTreeMap;

    /// A Wednesday.
    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 16).unwrap()
    }

    fn planned(week_start: NaiveDate, weekday: i32, periods: i32) -> Planned<'static> {
        Planned {
            week_start,
            weekday,
            period: 3,
            periods,
            subject: "math",
        }
    }

    fn this_week() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 14).unwrap()
    }

    fn change() -> Change<'static> {
        Change {
            weekday: None,
            period: None,
            periods: None,
            subject: None,
            room: None,
            cancelled: false,
        }
    }

    fn cancelled() -> Option<Change<'static>> {
        Some(Change {
            cancelled: true,
            ..change()
        })
    }

    fn message(
        planned: Planned<'static>,
        change: Option<Change<'static>>,
        locale: Locale,
    ) -> String {
        LessonChange::of(planned, change)
            .unwrap()
            .message(locale, today())
    }

    #[test]
    fn the_day_is_said_relative_to_today() {
        let on =
            |week_start, weekday| message(planned(week_start, weekday, 1), cancelled(), Locale::En);
        let next_week = NaiveDate::from_ymd_opt(2026, 12, 21).unwrap();
        let in_two_weeks = NaiveDate::from_ymd_opt(2026, 12, 28).unwrap();
        assert_eq!(on(this_week(), 3), "Math today (period 3) is canceled.");
        assert_eq!(on(this_week(), 4), "Math tomorrow (period 3) is canceled.");
        assert_eq!(on(this_week(), 5), "Math on Friday (period 3) is canceled.");
        assert_eq!(on(next_week, 2), "Math on Tuesday (period 3) is canceled.");
        assert_eq!(on(next_week, 3), "Math next week (period 3) is canceled.");
        assert_eq!(
            on(in_two_weeks, 1),
            "Math in 2 weeks (period 3) is canceled."
        );
        assert_eq!(
            message(planned(this_week(), 5, 1), cancelled(), Locale::De),
            "Mathe am Freitag (3. Stunde) fällt aus."
        );
    }

    #[test]
    fn a_double_period_is_joined_by_a_slash_and_longer_ones_by_a_dash() {
        assert_eq!(
            message(planned(this_week(), 3, 2), cancelled(), Locale::En),
            "Math today (period 3/4) is canceled."
        );
        assert_eq!(
            message(planned(this_week(), 3, 3), cancelled(), Locale::En),
            "Math today (period 3–5) is canceled."
        );
        assert_eq!(
            message(planned(this_week(), 3, 2), cancelled(), Locale::De),
            "Mathe heute (3./4. Stunde) fällt aus."
        );
    }

    #[test]
    fn only_the_most_important_part_of_a_change_is_told() {
        let everything = Some(Change {
            weekday: Some("5"),
            period: Some(5),
            subject: Some("english"),
            room: Some("B12"),
            ..change()
        });
        assert_eq!(
            message(planned(this_week(), 3, 1), everything, Locale::En),
            "Math today (period 3) is replaced by English."
        );
        let moved = Some(Change {
            weekday: Some("5"),
            period: Some(5),
            periods: Some(2),
            room: Some("B12"),
            ..change()
        });
        assert_eq!(
            message(planned(this_week(), 3, 1), moved, Locale::En),
            "Math today (period 3) is now on Friday in period 5/6."
        );
        let later = Some(Change {
            period: Some(6),
            ..change()
        });
        assert_eq!(
            message(planned(this_week(), 3, 1), later, Locale::De),
            "Mathe heute (3. Stunde) ist jetzt in der 6. Stunde."
        );
        let room = Some(Change {
            room: Some("B12"),
            weekday: Some("3"),
            ..change()
        });
        assert_eq!(
            message(planned(this_week(), 3, 1), room, Locale::En),
            "Math today (period 3) is in room B12."
        );
        assert_eq!(
            message(planned(this_week(), 3, 1), None, Locale::En),
            "Math today (period 3) takes place as planned again."
        );
        let empty = Some(Change {
            subject: Some(""),
            room: Some(""),
            ..change()
        });
        assert_eq!(
            message(planned(this_week(), 3, 1), empty, Locale::En),
            "Math today (period 3) changed."
        );
    }

    #[test]
    fn a_lesson_is_over_after_its_last_period_wherever_it_was_moved() {
        // Period 3 runs from 9:30 to 10:15.
        let config = ScheduleConfigDto {
            start_time: "08:00".to_owned(),
            total_slots: 8,
            lesson_duration_mins: 45,
            breaks: BTreeMap::new(),
            day_breaks: BTreeMap::new(),
        };
        let at = |hour, minute| today().and_time(NaiveTime::from_hms_opt(hour, minute, 0).unwrap());
        let today_cancelled = LessonChange::of(planned(this_week(), 3, 1), cancelled()).unwrap();
        assert!(!today_cancelled.is_over(at(10, 0), &config));
        assert!(today_cancelled.is_over(at(10, 15), &config));
        let yesterday = LessonChange::of(planned(this_week(), 2, 1), cancelled()).unwrap();
        assert!(yesterday.is_over(at(7, 0), &config));
        let moved_to_friday = Some(Change {
            weekday: Some("5"),
            ..change()
        });
        let moved = LessonChange::of(planned(this_week(), 2, 1), moved_to_friday).unwrap();
        assert!(!moved.is_over(at(12, 0), &config));
        let unreadable = ScheduleConfigDto {
            start_time: "soon".to_owned(),
            ..config
        };
        assert!(!today_cancelled.is_over(at(23, 0), &unreadable));
        assert!(yesterday.is_over(at(0, 0), &unreadable));
    }

    #[test]
    fn a_weekday_outside_the_week_is_not_described() {
        assert_eq!(LessonChange::of(planned(this_week(), 0, 1), None), None);
        let outside = Some(Change {
            weekday: Some("9"),
            ..change()
        });
        assert_eq!(
            LessonChange::of(planned(this_week(), 3, 1), outside)
                .unwrap()
                .outcome,
            Outcome::Changed
        );
    }
}
