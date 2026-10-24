//! What a notification says, in the recipient's language. Each constructor
//! holds both languages side by side, as the authorization server's emails
//! do (docs/style-guide.md). Subjects are named as the app names them
//! (`courses.subjects.*`), which the tests check against its locale files.

use super::notification::{LessonChange, ScheduleChange};
use crate::common::locale::Locale;
use chrono::{Datelike, NaiveDate};

/// The pseudo-subject of Dalton lessons, named like a built-in subject.
pub const DALTON_SUBJECT_KEY: &str = "dalton";

/// The built-in subjects: the key a group stores, the German name, the
/// English name.
const SUBJECTS: &[(&str, &str, &str)] = &[
    ("art", "Kunst", "Art"),
    ("biology", "Biologie", "Biology"),
    ("chemistry", "Chemie", "Chemistry"),
    ("homeroom", "Klassenstunde", "Homeroom"),
    ("cs", "Informatik", "Computer Science"),
    ("dalton", "Dalton", "Dalton"),
    ("english", "Englisch", "English"),
    ("enrichment", "Enrichment", "Enrichment"),
    ("ethics", "Ethik", "Ethics"),
    ("french", "Französisch", "French"),
    ("geography", "Erdkunde", "Geography"),
    ("german", "Deutsch", "German"),
    ("history", "Geschichte", "History"),
    ("latin", "Latein", "Latin"),
    ("math", "Mathe", "Math"),
    ("music", "Musik", "Music"),
    ("pe", "Sport", "PE"),
    ("philosophy", "Philosophie", "Philosophy"),
    ("physics", "Physik", "Physics"),
    ("politics", "Politik", "Politics"),
    ("religion", "Religion", "Religion"),
    ("theater", "Theater", "Theater"),
    ("elective", "WPU", "Elective"),
];

/// What a notification shows: a title and the line below it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Alert {
    pub title: String,
    pub body: String,
}

impl Alert {
    /// The group speaks, like a sender in a chat, so its name is the title.
    pub fn announcement(group: &str, content: &str) -> Self {
        Self {
            title: group.to_owned(),
            body: content.to_owned(),
        }
    }

    /// The title says what happens to the lesson, the line below where and
    /// when: "Mathe fällt aus" over "10b · Mo., 27.10., 3. Stunde".
    pub fn schedule_change(locale: Locale, group: &str, change: &ScheduleChange) -> Self {
        let lesson = &change.lesson;
        let name = |at: Position| {
            lesson_name(
                locale,
                lesson.subject.as_deref(),
                lesson.course.as_deref(),
                at,
            )
        };
        let planned = When {
            date: change.planned_date(),
            slot: lesson.slot,
            duration: lesson.duration,
        };

        let LessonChange::Set(sub) = &change.change else {
            let title = match locale {
                Locale::De => format!("{} findet wie geplant statt", name(Position::Start)),
                Locale::En => format!("{} takes place as planned", name(Position::Start)),
            };
            return Self {
                title,
                body: format!("{group} · {}", planned.text(locale)),
            };
        };

        let now = When {
            date: change.date(),
            slot: sub.slot.unwrap_or(lesson.slot),
            duration: sub.duration.unwrap_or(lesson.duration),
        };
        let moved = now.date != planned.date || now.slot != planned.slot;
        let replacement = sub.subject.as_deref().filter(|new| {
            !lesson
                .subject
                .as_deref()
                .is_some_and(|old| same_subject(new, old))
        });
        let room = sub
            .room
            .as_deref()
            .filter(|room| lesson.room.as_deref() != Some(*room));

        let title = if sub.cancelled {
            match locale {
                Locale::De => format!("{} fällt aus", name(Position::Start)),
                Locale::En => format!("{} is canceled", name(Position::Start)),
            }
        } else if let Some(new) = replacement {
            let new = subject_label(new, locale);
            match locale {
                Locale::De => format!("{new} statt {}", name(Position::Within)),
                Locale::En => format!("{new} instead of {}", name(Position::Within)),
            }
        } else if moved {
            match locale {
                Locale::De => format!("{} wird verschoben", name(Position::Start)),
                Locale::En => format!("{} is rescheduled", name(Position::Start)),
            }
        } else if let Some(room) = room {
            match locale {
                Locale::De => format!("{} in Raum {room}", name(Position::Start)),
                Locale::En => format!("{} in room {room}", name(Position::Start)),
            }
        } else {
            match locale {
                Locale::De => format!("{} ändert sich", name(Position::Start)),
                Locale::En => format!("{} changes", name(Position::Start)),
            }
        };

        let mut details = if sub.cancelled {
            planned.text(locale)
        } else if moved {
            format!("{} → {}", planned.text(locale), now.text(locale))
        } else {
            now.text(locale)
        };
        if let Some(room) = room.filter(|_| !sub.cancelled && (replacement.is_some() || moved)) {
            details.push_str(&match locale {
                Locale::De => format!(", Raum {room}"),
                Locale::En => format!(", room {room}"),
            });
        }

        Self {
            title,
            body: format!("{group} · {details}"),
        }
    }

    /// What the push service shows when the device cannot read the
    /// notification, such as after the app was signed out on it.
    pub const fn undecryptable(locale: Locale) -> &'static str {
        match locale {
            Locale::De => "Neue Benachrichtigung",
            Locale::En => "New notification",
        }
    }
}

/// When a lesson takes place: "Mo., 27.10., 3. Stunde".
struct When {
    date: NaiveDate,
    slot: i32,
    duration: i32,
}

impl When {
    fn text(&self, locale: Locale) -> String {
        format!("{}, {}", date(locale, self.date), self.periods(locale))
    }

    /// As the schedule names them (`schedule.period`, `schedule.periods`),
    /// within a sentence.
    fn periods(&self, locale: Locale) -> String {
        let last = self.slot + self.duration.max(1) - 1;
        match (locale, last > self.slot) {
            (Locale::De, false) => format!("{}. Stunde", self.slot),
            (Locale::De, true) => format!("{}.–{last}. Stunde", self.slot),
            (Locale::En, false) => format!("period {}", self.slot),
            (Locale::En, true) => format!("periods {}–{last}", self.slot),
        }
    }
}

/// A date as the app shows a short one: `Intl.DateTimeFormat` with the short
/// weekday, the day and the month, "Mo., 27.10." and "Mon, Oct 27".
fn date(locale: Locale, date: NaiveDate) -> String {
    const DE_WEEKDAYS: [&str; 7] = ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."];
    const EN_WEEKDAYS: [&str; 7] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const EN_MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];

    let weekday = date.weekday().num_days_from_monday() as usize;
    match locale {
        Locale::De => format!("{}, {}.{}.", DE_WEEKDAYS[weekday], date.day(), date.month()),
        Locale::En => format!(
            "{}, {} {}",
            EN_WEEKDAYS[weekday],
            EN_MONTHS[date.month0() as usize],
            date.day()
        ),
    }
}

/// Where a lesson's name stands in its sentence, which English capitalizes
/// for the generic word.
#[derive(Clone, Copy)]
enum Position {
    Start,
    Within,
}

/// The subject with the course the change applies to, as the schedule shows
/// a lesson ("Mathe Hr. Müller"). A lesson whose subject was deleted is just
/// class.
fn lesson_name(
    locale: Locale,
    subject: Option<&str>,
    course: Option<&str>,
    at: Position,
) -> String {
    let Some(subject) = subject else {
        return match (locale, at) {
            (Locale::De, _) => "Unterricht",
            (Locale::En, Position::Start) => "Class",
            (Locale::En, Position::Within) => "class",
        }
        .to_owned();
    };

    let subject = subject_label(subject, locale);
    match course {
        Some(course) => format!("{subject} {}", course_label(course, locale)),
        None => subject,
    }
}

/// A built-in subject in the reader's language, whether stored by its key or
/// typed in either language; any other name as it was typed.
fn subject_label(name: &str, locale: Locale) -> String {
    builtin_subject(name).map_or_else(|| name.to_owned(), |subject| localized(subject, locale))
}

/// Courses are named freely; only a leading title is translated, unless the
/// whole name is a built-in subject, as WPU courses are.
fn course_label(name: &str, locale: Locale) -> String {
    if let Some(subject) = builtin_subject(name) {
        return localized(subject, locale);
    }

    let titles = match locale {
        Locale::De => [("Herr", "Hr."), ("Frau", "Fr.")],
        Locale::En => [("Herr", "Mr."), ("Frau", "Ms.")],
    };
    for (german, title) in titles {
        if let Some(rest) = name.strip_prefix(german)
            && rest.starts_with(char::is_whitespace)
        {
            return format!("{title} {}", rest.trim_start());
        }
    }
    name.to_owned()
}

fn same_subject(a: &str, b: &str) -> bool {
    match (builtin_subject(a), builtin_subject(b)) {
        (Some(a), Some(b)) => a.0 == b.0,
        _ => a.trim().to_lowercase() == b.trim().to_lowercase(),
    }
}

fn localized(subject: &(&str, &'static str, &'static str), locale: Locale) -> String {
    match locale {
        Locale::De => subject.1,
        Locale::En => subject.2,
    }
    .to_owned()
}

/// The built-in subject a stored name stands for. Only the key names the
/// Dalton pseudo-subject; a group's own subject may be called "Dalton".
fn builtin_subject(name: &str) -> Option<&'static (&'static str, &'static str, &'static str)> {
    if name == DALTON_SUBJECT_KEY {
        return SUBJECTS.iter().find(|(key, ..)| *key == DALTON_SUBJECT_KEY);
    }
    let name = name.trim().to_lowercase();
    SUBJECTS
        .iter()
        .filter(|(key, ..)| *key != DALTON_SUBJECT_KEY)
        .find(|(key, de, en)| {
            [key, de, en]
                .iter()
                .any(|known| known.to_lowercase() == name)
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::push::notification::{Lesson, Substitution};
    use uuid::Uuid;

    fn monday() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 10, 26).unwrap()
    }

    fn math(change: LessonChange) -> ScheduleChange {
        ScheduleChange {
            lesson_id: Uuid::nil(),
            week_start: monday(),
            lesson: Lesson {
                day: 1,
                slot: 3,
                duration: 1,
                subject: Some("math".to_owned()),
                course: None,
                room: Some("A101".to_owned()),
            },
            change,
        }
    }

    fn set(sub: Substitution) -> LessonChange {
        LessonChange::Set(sub)
    }

    fn alerts(change: &ScheduleChange) -> [(String, String); 2] {
        [Locale::De, Locale::En].map(|locale| {
            let alert = Alert::schedule_change(locale, "10b", change);
            (alert.title, alert.body)
        })
    }

    fn pair(title: &str, body: &str) -> (String, String) {
        (title.to_owned(), body.to_owned())
    }

    #[test]
    fn a_cancelled_lesson() {
        let change = math(set(Substitution {
            cancelled: true,
            ..Substitution::default()
        }));

        assert_eq!(
            alerts(&change),
            [
                pair("Mathe fällt aus", "10b · Mo., 26.10., 3. Stunde"),
                pair("Math is canceled", "10b · Mon, Oct 26, period 3"),
            ]
        );
    }

    #[test]
    fn another_subject_in_another_room() {
        let change = math(set(Substitution {
            subject: Some("Deutsch".to_owned()),
            room: Some("B204".to_owned()),
            ..Substitution::default()
        }));

        assert_eq!(
            alerts(&change),
            [
                pair(
                    "Deutsch statt Mathe",
                    "10b · Mo., 26.10., 3. Stunde, Raum B204"
                ),
                pair(
                    "German instead of Math",
                    "10b · Mon, Oct 26, period 3, room B204"
                ),
            ]
        );
    }

    #[test]
    fn a_lesson_moved_to_another_day() {
        let change = math(set(Substitution {
            day: Some(4),
            slot: Some(5),
            duration: Some(2),
            ..Substitution::default()
        }));

        assert_eq!(
            alerts(&change),
            [
                pair(
                    "Mathe wird verschoben",
                    "10b · Mo., 26.10., 3. Stunde → Do., 29.10., 5.–6. Stunde"
                ),
                pair(
                    "Math is rescheduled",
                    "10b · Mon, Oct 26, period 3 → Thu, Oct 29, periods 5–6"
                ),
            ]
        );
    }

    #[test]
    fn a_new_room() {
        let change = math(set(Substitution {
            room: Some("B204".to_owned()),
            ..Substitution::default()
        }));

        assert_eq!(
            alerts(&change),
            [
                pair("Mathe in Raum B204", "10b · Mo., 26.10., 3. Stunde"),
                pair("Math in room B204", "10b · Mon, Oct 26, period 3"),
            ]
        );
    }

    #[test]
    fn what_repeats_the_plan_is_no_change() {
        let change = math(set(Substitution {
            subject: Some("Mathe".to_owned()),
            room: Some("A101".to_owned()),
            duration: Some(2),
            ..Substitution::default()
        }));

        assert_eq!(
            alerts(&change),
            [
                pair("Mathe ändert sich", "10b · Mo., 26.10., 3.–4. Stunde"),
                pair("Math changes", "10b · Mon, Oct 26, periods 3–4"),
            ]
        );
    }

    #[test]
    fn a_withdrawn_change() {
        let mut change = math(LessonChange::Withdrawn);
        change.lesson.course = Some("Herr Müller".to_owned());

        assert_eq!(
            alerts(&change),
            [
                pair(
                    "Mathe Hr. Müller findet wie geplant statt",
                    "10b · Mo., 26.10., 3. Stunde"
                ),
                pair(
                    "Math Mr. Müller takes place as planned",
                    "10b · Mon, Oct 26, period 3"
                ),
            ]
        );
    }

    #[test]
    fn a_lesson_without_its_subject() {
        let mut change = math(set(Substitution {
            subject: Some("pe".to_owned()),
            ..Substitution::default()
        }));
        change.lesson.subject = None;

        assert_eq!(alerts(&change)[0].0, "Sport statt Unterricht");
        assert_eq!(alerts(&change)[1].0, "PE instead of class");
    }

    #[test]
    fn typed_subjects_stay_as_typed_unless_built_in() {
        assert_eq!(subject_label("Math", Locale::De), "Mathe");
        assert_eq!(subject_label(" französisch ", Locale::En), "French");
        assert_eq!(subject_label("dalton", Locale::De), "Dalton");
        assert_eq!(subject_label("Robotik", Locale::En), "Robotik");
        assert_eq!(course_label("Frau  Weber", Locale::En), "Ms. Weber");
        assert_eq!(course_label("Herrmann", Locale::De), "Herrmann");
        assert_eq!(course_label("french", Locale::De), "Französisch");
    }

    #[test]
    fn dates_read_as_the_app_shows_them() {
        let date = NaiveDate::from_ymd_opt(2026, 11, 3).unwrap();
        assert_eq!(super::date(Locale::De, date), "Di., 3.11.");
        assert_eq!(super::date(Locale::En, date), "Tue, Nov 3");
    }

    #[test]
    fn announcements_come_from_their_group() {
        assert_eq!(
            Alert::announcement("10b", "Bring your books"),
            Alert {
                title: "10b".to_owned(),
                body: "Bring your books".to_owned()
            }
        );
    }

    /// The app's own names for the subjects and the teachers' titles, which
    /// a notification must not word differently.
    #[test]
    fn subjects_are_named_as_the_app_names_them() {
        let courses = |locale: &str| -> serde_json::Value {
            let path = format!(
                "{}/../client/src/i18n/locales/{locale}/courses.json",
                env!("CARGO_MANIFEST_DIR")
            );
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
        };
        let (de, en) = (courses("de"), courses("en"));

        let app_keys: Vec<_> = de["subjects"].as_object().unwrap().keys().collect();
        let our_keys: Vec<_> = SUBJECTS.iter().map(|(key, ..)| key).collect();
        assert_eq!(app_keys.len(), our_keys.len());
        for (key, german, english) in SUBJECTS {
            assert_eq!(de["subjects"][key], *german, "{key}");
            assert_eq!(en["subjects"][key], *english, "{key}");
        }

        assert_eq!(de["teacher_titles"]["mr"], "Hr.");
        assert_eq!(de["teacher_titles"]["ms"], "Fr.");
        assert_eq!(en["teacher_titles"]["mr"], "Mr.");
        assert_eq!(en["teacher_titles"]["ms"], "Ms.");
    }
}
