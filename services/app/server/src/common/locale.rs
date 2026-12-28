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
