use chrono::{Datelike, NaiveDate, Weekday};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type,
)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum Locale {
    #[default]
    De,
    En,
    Es,
    Fr,
    Tr,
}

impl Locale {
    /// Preferences are stored as free-form JSON, so rows written before the
    /// language was validated may hold anything.
    pub fn from_stored(value: Option<&str>) -> Self {
        match value {
            Some("en") => Self::En,
            Some("es") => Self::Es,
            Some("fr") => Self::Fr,
            Some("tr") => Self::Tr,
            _ => Self::De,
        }
    }

    /// As the weekday reads within a sentence.
    pub fn weekday(self, day: Weekday) -> &'static str {
        let names = match self {
            Self::De => [
                "Montag",
                "Dienstag",
                "Mittwoch",
                "Donnerstag",
                "Freitag",
                "Samstag",
                "Sonntag",
            ],
            Self::En => [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ],
            Self::Es => [
                "lunes",
                "martes",
                "miércoles",
                "jueves",
                "viernes",
                "sábado",
                "domingo",
            ],
            Self::Fr => [
                "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche",
            ],
            Self::Tr => [
                "pazartesi",
                "salı",
                "çarşamba",
                "perşembe",
                "cuma",
                "cumartesi",
                "pazar",
            ],
        };
        names[day.num_days_from_monday() as usize]
    }

    fn month(self, date: NaiveDate) -> &'static str {
        let names = match self {
            Self::De => [
                "Januar",
                "Februar",
                "März",
                "April",
                "Mai",
                "Juni",
                "Juli",
                "August",
                "September",
                "Oktober",
                "November",
                "Dezember",
            ],
            Self::En => [
                "January",
                "February",
                "March",
                "April",
                "May",
                "June",
                "July",
                "August",
                "September",
                "October",
                "November",
                "December",
            ],
            Self::Es => [
                "enero",
                "febrero",
                "marzo",
                "abril",
                "mayo",
                "junio",
                "julio",
                "agosto",
                "septiembre",
                "octubre",
                "noviembre",
                "diciembre",
            ],
            Self::Fr => [
                "janvier",
                "février",
                "mars",
                "avril",
                "mai",
                "juin",
                "juillet",
                "août",
                "septembre",
                "octobre",
                "novembre",
                "décembre",
            ],
            Self::Tr => [
                "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül",
                "Ekim", "Kasım", "Aralık",
            ],
        };
        names[date.month0() as usize]
    }

    fn short_month(self, date: NaiveDate) -> &'static str {
        let names = match self {
            Self::De => [
                "Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.",
                "Nov.", "Dez.",
            ],
            Self::En => [
                "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
            ],
            Self::Es => [
                "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic",
            ],
            Self::Fr => [
                "janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.",
                "nov.", "déc.",
            ],
            Self::Tr => [
                "Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
            ],
        };
        names[date.month0() as usize]
    }

    fn short_weekday(self, date: NaiveDate) -> &'static str {
        let names = match self {
            Self::De => ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."],
            Self::En => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            Self::Es => ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"],
            Self::Fr => ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
            Self::Tr => ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"],
        };
        names[date.weekday().num_days_from_monday() as usize]
    }

    /// The day where there is little room, such as on a widget.
    pub fn short_date(self, date: NaiveDate) -> String {
        let month = self.short_month(date);
        let day = date.day();
        match self {
            Self::De => format!("{day}. {month}"),
            Self::En => format!("{month} {day}"),
            Self::Es | Self::Fr | Self::Tr => format!("{day} {month}"),
        }
    }

    pub fn short_date_with_weekday(self, date: NaiveDate) -> String {
        let weekday = self.short_weekday(date);
        let date = self.short_date(date);
        match self {
            Self::De | Self::Fr => format!("{weekday} {date}"),
            Self::En | Self::Es => format!("{weekday}, {date}"),
            Self::Tr => format!("{date} {weekday}"),
        }
    }

    /// The month once where both days are in it.
    pub fn short_date_range(self, first: NaiveDate, last: NaiveDate) -> String {
        if (first.year(), first.month()) != (last.year(), last.month()) {
            return format!("{} – {}", self.short_date(first), self.short_date(last));
        }
        let month = self.short_month(first);
        let (first, last) = (first.day(), last.day());
        match self {
            Self::De => format!("{first}.–{last}. {month}"),
            Self::En => format!("{month} {first}–{last}"),
            Self::Es | Self::Fr | Self::Tr => format!("{first}–{last} {month}"),
        }
    }

    /// The day as the app writes it out where a task is read closely.
    pub fn long_date(self, date: NaiveDate) -> String {
        let weekday = self.weekday(date.weekday());
        let month = self.month(date);
        let day = date.day();
        match self {
            Self::De => format!("{weekday}, {day}. {month}"),
            Self::En => format!("{weekday}, {month} {day}"),
            Self::Es => format!("{weekday}, {day} de {month}"),
            Self::Fr => format!("{weekday} {day} {month}"),
            // Turkish capitalizes a weekday only as part of a date.
            Self::Tr => {
                let (initial, rest) =
                    weekday.split_at(weekday.chars().next().map_or(0, char::len_utf8));
                format!("{day} {month} {}{rest}", initial.to_uppercase())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_values_fall_back_to_german() {
        assert_eq!(Locale::from_stored(Some("de")), Locale::De);
        assert_eq!(Locale::from_stored(Some("en")), Locale::En);
        assert_eq!(Locale::from_stored(Some("es")), Locale::Es);
        assert_eq!(Locale::from_stored(Some("fr")), Locale::Fr);
        assert_eq!(Locale::from_stored(Some("tr")), Locale::Tr);
        assert_eq!(Locale::from_stored(Some("ja")), Locale::De);
        assert_eq!(Locale::from_stored(None), Locale::De);
    }

    /// As `Intl.DateTimeFormat` writes them, which the app uses.
    #[test]
    fn dates_read_as_in_the_app() {
        let day = NaiveDate::from_ymd_opt(2027, 1, 7).unwrap();
        for (locale, expected) in [
            (Locale::De, "Donnerstag, 7. Januar"),
            (Locale::En, "Thursday, January 7"),
            (Locale::Es, "jueves, 7 de enero"),
            (Locale::Fr, "jeudi 7 janvier"),
            (Locale::Tr, "7 Ocak Perşembe"),
        ] {
            assert_eq!(locale.long_date(day), expected);
        }
        let wednesday = NaiveDate::from_ymd_opt(2026, 8, 5).unwrap();
        assert_eq!(Locale::Tr.long_date(wednesday), "5 Ağustos Çarşamba");
    }

    #[test]
    fn short_dates_name_a_shared_month_once() {
        let day = |month, day| NaiveDate::from_ymd_opt(2026, month, day).unwrap();
        for (locale, date, range, across) in [
            (
                Locale::De,
                "Mo. 6. Apr.",
                "28.–29. März",
                "28. März – 2. Apr.",
            ),
            (Locale::En, "Mon, Apr 6", "Mar 28–29", "Mar 28 – Apr 2"),
            (Locale::Es, "lun, 6 abr", "28–29 mar", "28 mar – 2 abr"),
            (Locale::Fr, "lun. 6 avr.", "28–29 mars", "28 mars – 2 avr."),
            (Locale::Tr, "6 Nis Pzt", "28–29 Mar", "28 Mar – 2 Nis"),
        ] {
            assert_eq!(locale.short_date_with_weekday(day(4, 6)), date);
            assert_eq!(locale.short_date_range(day(3, 28), day(3, 29)), range);
            assert_eq!(locale.short_date_range(day(3, 28), day(4, 2)), across);
        }
    }

    #[test]
    fn deserializes_only_supported_languages() {
        for (raw, expected) in [
            (r#""de""#, Locale::De),
            (r#""en""#, Locale::En),
            (r#""es""#, Locale::Es),
            (r#""fr""#, Locale::Fr),
            (r#""tr""#, Locale::Tr),
        ] {
            assert_eq!(serde_json::from_str::<Locale>(raw).unwrap(), expected);
        }
        assert!(serde_json::from_str::<Locale>(r#""ja""#).is_err());
    }
}
