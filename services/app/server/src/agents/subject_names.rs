//! Subjects as the app shows them, for an assistant to read in the user's
//! language. Subjects picked from the built-in list are stored by their
//! translation key (`math`), everything else by the name the owner typed; a
//! typed name that matches a built-in subject in any supported language counts
//! as it, as in the app (`services/app/client/src/modules/courses/utils/subjectLabels.ts`).

use crate::common::locale::Locale;

struct BuiltInSubject {
    key: &'static str,
    de: &'static str,
    en: &'static str,
    es: &'static str,
    fr: &'static str,
    tr: &'static str,
}

impl BuiltInSubject {
    const fn new(
        key: &'static str,
        de: &'static str,
        en: &'static str,
        es: &'static str,
        fr: &'static str,
        tr: &'static str,
    ) -> Self {
        Self {
            key,
            de,
            en,
            es,
            fr,
            tr,
        }
    }

    fn label(&self, locale: Locale) -> &'static str {
        match locale {
            Locale::De => self.de,
            Locale::En => self.en,
            Locale::Es => self.es,
            Locale::Fr => self.fr,
            Locale::Tr => self.tr,
        }
    }
}

/// The built-in subjects: key, German, English, Spanish, French, Turkish.
/// A copy of the app's `courses.subjects`, held to it by the test below.
const BUILT_IN_SUBJECTS: [BuiltInSubject; 29] = [
    BuiltInSubject::new("art", "Kunst", "Art", "Arte", "Arts plastiques", "Sanat"),
    BuiltInSubject::new(
        "biology",
        "Biologie",
        "Biology",
        "Biología",
        "Biologie",
        "Biyoloji",
    ),
    BuiltInSubject::new(
        "chemistry",
        "Chemie",
        "Chemistry",
        "Química",
        "Chimie",
        "Kimya",
    ),
    BuiltInSubject::new(
        "homeroom",
        "Klassenstunde",
        "Homeroom",
        "Tutoría",
        "Vie de classe",
        "Sınıf saati",
    ),
    BuiltInSubject::new(
        "cs",
        "Informatik",
        "Computer Science",
        "Informática",
        "Informatique",
        "Bilişim",
    ),
    BuiltInSubject::new("dalton", "Dalton", "Dalton", "Dalton", "Dalton", "Dalton"),
    BuiltInSubject::new(
        "english",
        "Englisch",
        "English",
        "Inglés",
        "Anglais",
        "İngilizce",
    ),
    BuiltInSubject::new(
        "enrichment",
        "Enrichment",
        "Enrichment",
        "Profundización",
        "Approfondissement",
        "Zenginleştirme",
    ),
    BuiltInSubject::new("ethics", "Ethik", "Ethics", "Ética", "Éthique", "Etik"),
    BuiltInSubject::new(
        "french",
        "Französisch",
        "French",
        "Francés",
        "Français",
        "Fransızca",
    ),
    BuiltInSubject::new(
        "geography",
        "Erdkunde",
        "Geography",
        "Geografía",
        "Géographie",
        "Coğrafya",
    ),
    BuiltInSubject::new(
        "german", "Deutsch", "German", "Alemán", "Allemand", "Almanca",
    ),
    BuiltInSubject::new(
        "history",
        "Geschichte",
        "History",
        "Historia",
        "Histoire",
        "Tarih",
    ),
    BuiltInSubject::new("latin", "Latein", "Latin", "Latín", "Latin", "Latince"),
    BuiltInSubject::new("math", "Mathe", "Math", "Matemática", "Maths", "Matematik"),
    BuiltInSubject::new("music", "Musik", "Music", "Música", "Musique", "Müzik"),
    BuiltInSubject::new(
        "pe",
        "Sport",
        "PE",
        "Educación física",
        "Sport",
        "Beden eğitimi",
    ),
    BuiltInSubject::new(
        "philosophy",
        "Philosophie",
        "Philosophy",
        "Filosofía",
        "Philosophie",
        "Felsefe",
    ),
    BuiltInSubject::new(
        "physics", "Physik", "Physics", "Física", "Physique", "Fizik",
    ),
    BuiltInSubject::new(
        "politics",
        "Politik",
        "Politics",
        "Política",
        "Politique",
        "Siyaset",
    ),
    BuiltInSubject::new(
        "religion",
        "Religion",
        "Religion",
        "Religión",
        "Religion",
        "Din kültürü",
    ),
    BuiltInSubject::new(
        "theater",
        "Theater",
        "Theater",
        "Teatro",
        "Théâtre",
        "Tiyatro",
    ),
    BuiltInSubject::new(
        "elective", "WPU", "Elective", "Electivo", "Option", "Seçmeli",
    ),
    BuiltInSubject::new(
        "italian",
        "Italienisch",
        "Italian",
        "Italiano",
        "Italien",
        "İtalyanca",
    ),
    BuiltInSubject::new("russian", "Russisch", "Russian", "Ruso", "Russe", "Rusça"),
    BuiltInSubject::new(
        "science",
        "NaWi",
        "Science",
        "Ciencias naturales",
        "Sciences",
        "Fen bilimleri",
    ),
    BuiltInSubject::new(
        "social_studies",
        "GeWi",
        "Social Studies",
        "Ciencias sociales",
        "Sciences sociales",
        "Sosyal bilgiler",
    ),
    BuiltInSubject::new(
        "spanish",
        "Spanisch",
        "Spanish",
        "Español",
        "Espagnol",
        "İspanyolca",
    ),
    BuiltInSubject::new("turkish", "Türkisch", "Turkish", "Turco", "Turc", "Türkçe"),
];

/// Turkish `İ` lowercases to `i\u{0307}` in locale-independent Unicode, and
/// `I` to `i` instead of `ı`. Fold both explicitly so `"İngilizce"` and
/// `"ingilizce"` match either way.
fn lowercase_tr(text: &str) -> String {
    text.replace('İ', "i").replace('I', "ı").to_lowercase()
}

/// The built-in translation key a subject name stands for in any supported
/// language (excluding the `dalton` pseudo-subject, which has no subject row).
pub fn built_in_subject_key(text: &str) -> Option<&'static str> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    let wanted = trimmed.to_lowercase();
    let wanted_tr = lowercase_tr(trimmed);
    BUILT_IN_SUBJECTS
        .iter()
        .filter(|subject| subject.key != "dalton")
        .find(|subject| {
            subject.key == wanted
                || subject.de.to_lowercase() == wanted
                || subject.en.to_lowercase() == wanted
                || subject.es.to_lowercase() == wanted
                || subject.fr.to_lowercase() == wanted
                || lowercase_tr(subject.tr) == wanted_tr
        })
        .map(|subject| subject.key)
}

/// Turns stored subject and course names into what the user reads.
#[derive(Debug, Clone, Copy)]
pub struct SubjectNames {
    locale: Locale,
}

impl SubjectNames {
    pub fn new(locale: Locale) -> Self {
        Self { locale }
    }

    pub fn locale(self) -> Locale {
        self.locale
    }

    pub fn subject(self, stored: &str) -> String {
        self.built_in(stored).unwrap_or_else(|| stored.to_owned())
    }

    /// Course names are typed freely; only a whole name that is a built-in
    /// subject (WPU courses are named after one) and a leading teacher's
    /// title are translated.
    pub fn course(self, stored: &str) -> String {
        if let Some(label) = self.built_in(stored) {
            return label;
        }
        let titles = match self.locale {
            Locale::De => None,
            Locale::En => Some(("Mr", "Ms")),
            Locale::Es => Some(("Sr.", "Sra.")),
            Locale::Fr => Some(("M.", "Mme")),
            Locale::Tr => Some(("Bay", "Bayan")),
        };
        if let Some((mr, ms)) = titles {
            if let Some(rest) = stored.strip_prefix("Herr ") {
                return format!("{mr} {rest}");
            }
            if let Some(rest) = stored.strip_prefix("Frau ") {
                return format!("{ms} {rest}");
            }
        }
        stored.to_owned()
    }

    fn built_in(self, stored: &str) -> Option<String> {
        let trimmed = stored.trim();
        let wanted = trimmed.to_lowercase();
        let wanted_tr = lowercase_tr(trimmed);
        BUILT_IN_SUBJECTS
            .iter()
            .find(|subject| {
                subject.key == wanted
                    || subject.de.to_lowercase() == wanted
                    || subject.en.to_lowercase() == wanted
                    || subject.es.to_lowercase() == wanted
                    || subject.fr.to_lowercase() == wanted
                    || lowercase_tr(subject.tr) == wanted_tr
            })
            .map(|subject| subject.label(self.locale).to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    const DE: SubjectNames = SubjectNames { locale: Locale::De };
    const EN: SubjectNames = SubjectNames { locale: Locale::En };
    const ES: SubjectNames = SubjectNames { locale: Locale::Es };
    const FR: SubjectNames = SubjectNames { locale: Locale::Fr };
    const TR: SubjectNames = SubjectNames { locale: Locale::Tr };

    #[test]
    fn built_in_subjects_read_in_the_users_language() {
        assert_eq!(EN.subject("pe"), "PE");
        assert_eq!(DE.subject("pe"), "Sport");
        assert_eq!(ES.subject("pe"), "Educación física");
        assert_eq!(FR.subject("pe"), "Sport");
        assert_eq!(TR.subject("pe"), "Beden eğitimi");
        assert_eq!(EN.subject("Mathe"), "Math");
        assert_eq!(EN.subject("Matemática"), "Math");
        assert_eq!(EN.subject("Arts plastiques"), "Art");
        assert_eq!(EN.subject("İngilizce"), "English");
        assert_eq!(EN.subject("ingilizce"), "English");
        assert_eq!(TR.subject("english"), "İngilizce");
        assert_eq!(DE.subject("Robotik-AG"), "Robotik-AG");
        assert_eq!(EN.subject("wpu1"), "wpu1");
    }

    #[test]
    fn courses_translate_only_a_subject_name_or_a_title() {
        assert_eq!(EN.course("Herr Müller"), "Mr Müller");
        assert_eq!(EN.course("Frau Müller"), "Ms Müller");
        assert_eq!(DE.course("Herr Müller"), "Herr Müller");
        assert_eq!(ES.course("Herr Müller"), "Sr. Müller");
        assert_eq!(ES.course("Frau Müller"), "Sra. Müller");
        assert_eq!(FR.course("Herr Müller"), "M. Müller");
        assert_eq!(FR.course("Frau Müller"), "Mme Müller");
        assert_eq!(TR.course("Herr Müller"), "Bay Müller");
        assert_eq!(TR.course("Frau Müller"), "Bayan Müller");
        assert_eq!(EN.course("Informatik"), "Computer Science");
        assert_eq!(FR.course("Informatik"), "Informatique");
        assert_eq!(EN.course("Bio 1"), "Bio 1");
    }

    /// The copy against the app's own translations, so a subject added there
    /// is not shown to assistants by its key.
    #[test]
    fn the_copy_matches_the_apps_subjects() {
        fn subjects(json: &str) -> BTreeMap<String, String> {
            let courses: serde_json::Value = serde_json::from_str(json).unwrap();
            serde_json::from_value(courses["subjects"].clone()).unwrap()
        }
        let app_locales = [
            (
                Locale::De,
                subjects(include_str!(
                    "../../../client/src/i18n/locales/de/courses.json"
                )),
            ),
            (
                Locale::En,
                subjects(include_str!(
                    "../../../client/src/i18n/locales/en/courses.json"
                )),
            ),
            (
                Locale::Es,
                subjects(include_str!(
                    "../../../client/src/i18n/locales/es/courses.json"
                )),
            ),
            (
                Locale::Fr,
                subjects(include_str!(
                    "../../../client/src/i18n/locales/fr/courses.json"
                )),
            ),
            (
                Locale::Tr,
                subjects(include_str!(
                    "../../../client/src/i18n/locales/tr/courses.json"
                )),
            ),
        ];

        for (locale, expected) in app_locales {
            let copy: BTreeMap<String, String> = BUILT_IN_SUBJECTS
                .iter()
                .map(|subject| (subject.key.to_owned(), subject.label(locale).to_owned()))
                .collect();
            assert_eq!(copy, expected, "subjects mismatch for {locale:?}");
        }
    }
}
