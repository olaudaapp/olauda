//! What the widgets say. Where the app says the same, a test holds the copy to
//! its text.

use crate::common::locale::Locale;
use chrono::{NaiveDate, NaiveTime, Timelike};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Clock {
    Hours12,
    Hours24,
}

#[derive(Debug, Clone, Copy)]
pub struct Texts {
    pub locale: Locale,
    pub clock: Clock,
}

impl Texts {
    fn pick<T>(self, [de, en, es, fr, tr]: [T; 5]) -> T {
        match self.locale {
            Locale::De => de,
            Locale::En => en,
            Locale::Es => es,
            Locale::Fr => fr,
            Locale::Tr => tr,
        }
    }

    /// "Today", "Tomorrow", or the date.
    pub fn day(self, day: NaiveDate, today: NaiveDate) -> String {
        match (day - today).num_days() {
            0 => self
                .pick(["Heute", "Today", "Hoy", "Aujourd’hui", "Bugün"])
                .to_owned(),
            1 => self
                .pick(["Morgen", "Tomorrow", "Mañana", "Demain", "Yarın"])
                .to_owned(),
            _ => self.locale.short_date(day),
        }
    }

    pub fn back_to_school(self) -> &'static str {
        self.pick([
            "Schulbeginn",
            "Back to School",
            "Vuelta a clases",
            "Rentrée",
            "Okul başlangıcı",
        ])
    }

    pub fn no_region(self) -> &'static str {
        self.pick([
            "Keine Region ausgewählt",
            "No Region Set",
            "Sin región seleccionada",
            "Aucune région choisie",
            "Bölge seçilmedi",
        ])
    }

    pub fn school_starts_in(self, days: i64) -> String {
        if days == 1 {
            return self
                .pick([
                    "Morgen beginnt die Schule",
                    "School starts tomorrow",
                    "Mañana empiezan las clases",
                    "La rentrée est demain",
                    "Okul yarın başlıyor",
                ])
                .to_owned();
        }
        self.pick([
            format!("Noch {days} Tage bis Schulbeginn"),
            format!("{days} days until school starts"),
            format!("Faltan {days} días para que empiecen las clases"),
            format!("Rentrée dans {days} jours"),
            format!("Okulun başlamasına {days} gün kaldı"),
        ])
    }

    pub fn holidays_start_in(self, days: i64) -> String {
        if days == 1 {
            return self
                .pick([
                    "Morgen beginnen die Ferien",
                    "Holidays start tomorrow",
                    "Mañana empiezan las vacaciones",
                    "Les vacances commencent demain",
                    "Tatil yarın başlıyor",
                ])
                .to_owned();
        }
        self.pick([
            format!("Noch {days} Tage bis zu den Ferien"),
            format!("{days} days until the holidays"),
            format!("Faltan {days} días para las vacaciones"),
            format!("Vacances dans {days} jours"),
            format!("Tatile {days} gün kaldı"),
        ])
    }

    pub fn exam_starts_in(self, days: i64, subject: &str) -> String {
        match days {
            0 => self.pick([
                format!("Heute Prüfung: {subject}"),
                format!("Exam today: {subject}"),
                format!("Examen hoy: {subject}"),
                format!("Examen aujourd’hui\u{a0}: {subject}"),
                format!("Bugün sınav: {subject}"),
            ]),
            1 => self.pick([
                format!("Morgen Prüfung: {subject}"),
                format!("Exam tomorrow: {subject}"),
                format!("Examen mañana: {subject}"),
                format!("Examen demain\u{a0}: {subject}"),
                format!("Yarın sınav: {subject}"),
            ]),
            _ => self.pick([
                format!("Prüfung in {days} Tagen: {subject}"),
                format!("Exam in {days} days: {subject}"),
                format!("Examen en {days} días: {subject}"),
                format!("Examen dans {days} jours\u{a0}: {subject}"),
                format!("{days} gün sonra sınav: {subject}"),
            ]),
        }
    }

    pub fn time(self, time: NaiveTime) -> String {
        match self.clock {
            Clock::Hours24 => self.digits(time),
            Clock::Hours12 => self.with_half(self.digits(time), time),
        }
    }

    /// The half of the day once where both times share it.
    pub fn time_range(self, start: NaiveTime, end: NaiveTime) -> String {
        if self.clock == Clock::Hours12 && start.hour12().0 != end.hour12().0 {
            return format!("{} – {}", self.time(start), self.time(end));
        }
        let range = format!("{}–{}", self.digits(start), self.digits(end));
        match self.clock {
            Clock::Hours24 => range,
            Clock::Hours12 => self.with_half(range, start),
        }
    }

    fn digits(self, time: NaiveTime) -> String {
        let minute = time.minute();
        match self.clock {
            Clock::Hours12 => format!("{}:{minute:02}", time.hour12().1),
            Clock::Hours24 if self.locale == Locale::Es => format!("{}:{minute:02}", time.hour()),
            Clock::Hours24 => format!("{:02}:{minute:02}", time.hour()),
        }
    }

    fn with_half(self, digits: String, time: NaiveTime) -> String {
        let afternoon = time.hour12().0;
        match self.locale {
            Locale::Es => format!("{digits} {}", if afternoon { "p. m." } else { "a. m." }),
            Locale::Tr => format!("{} {digits}", if afternoon { "ÖS" } else { "ÖÖ" }),
            Locale::De | Locale::En | Locale::Fr => {
                format!("{digits} {}", if afternoon { "PM" } else { "AM" })
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn texts(locale: Locale, clock: Clock) -> Texts {
        Texts { locale, clock }
    }

    #[test]
    fn the_copies_match_the_apps() {
        macro_rules! app {
            ($locale:expr, $language:literal) => {
                (
                    $locale,
                    [
                        include_str!(concat!(
                            "../../../client/src/i18n/locales/",
                            $language,
                            "/schedule.json"
                        )),
                        include_str!(concat!(
                            "../../../client/src/i18n/locales/",
                            $language,
                            "/tasks.json"
                        )),
                    ],
                )
            };
        }
        /// The form of a counted text at `form`, filled in.
        fn filled(text: &Value, form: usize, days: i64) -> String {
            let form = text.as_str().unwrap().split(" | ").nth(form).unwrap();
            form.replace("{count}", &days.to_string())
        }

        for (locale, files) in [
            app!(Locale::De, "de"),
            app!(Locale::En, "en"),
            app!(Locale::Es, "es"),
            app!(Locale::Fr, "fr"),
            app!(Locale::Tr, "tr"),
        ] {
            let [schedule, tasks] = files.map(|json| serde_json::from_str::<Value>(json).unwrap());
            let texts = texts(locale, Clock::Hours24);
            let today = NaiveDate::from_ymd_opt(2026, 3, 27).unwrap();
            assert_eq!(texts.day(today, today), tasks["sections"]["today"]);
            assert_eq!(
                texts.day(today.succ_opt().unwrap(), today),
                tasks["sections"]["tomorrow"]
            );
            for (form, days) in [(0, 1), (1, 4)] {
                assert_eq!(
                    texts.school_starts_in(days),
                    filled(&schedule["school_starts_in"], form, days)
                );
            }
        }
    }

    #[test]
    fn times_follow_the_devices_clock() {
        let time = |hour, minute| NaiveTime::from_hms_opt(hour, minute, 0).unwrap();
        let german = texts(Locale::De, Clock::Hours24);
        assert_eq!(german.time(time(8, 0)), "08:00");
        assert_eq!(german.time_range(time(8, 0), time(8, 45)), "08:00–08:45");

        let english = texts(Locale::En, Clock::Hours12);
        assert_eq!(english.time(time(13, 5)), "1:05 PM");
        assert_eq!(english.time_range(time(8, 0), time(8, 45)), "8:00–8:45 AM");
        assert_eq!(
            english.time_range(time(11, 30), time(12, 15)),
            "11:30 AM – 12:15 PM"
        );
        let turkish = texts(Locale::Tr, Clock::Hours12);
        assert_eq!(turkish.time_range(time(8, 0), time(8, 45)), "ÖÖ 8:00–8:45");
    }
}
