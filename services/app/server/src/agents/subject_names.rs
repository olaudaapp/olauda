//! Subjects as the app shows them, for an assistant to read in the user's
//! language. Subjects picked from the built-in list are stored by their
//! translation key (`math`), everything else by the name the owner typed; a
//! typed name that matches a built-in subject in either language counts as it,
//! as in the app (`services/app/client/src/modules/courses/utils/subjectLabels.ts`).

use crate::common::locale::Locale;

/// The built-in subjects: key, German, English. A copy of the app's
/// `courses.subjects`, held to it by the test below.
const BUILT_IN_SUBJECTS: [(&str, &str, &str); 23] = [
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

/// Turns stored subject and course names into what the user reads.
#[derive(Debug, Clone, Copy)]
pub struct SubjectNames {
    locale: Locale,
}

impl SubjectNames {
    pub fn new(locale: Locale) -> Self {
        Self { locale }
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
        if self.locale == Locale::En {
            if let Some(rest) = stored.strip_prefix("Herr ") {
                return format!("Mr {rest}");
            }
            if let Some(rest) = stored.strip_prefix("Frau ") {
                return format!("Ms {rest}");
            }
        }
        stored.to_owned()
    }

    fn built_in(self, stored: &str) -> Option<String> {
        let wanted = stored.trim().to_lowercase();
        BUILT_IN_SUBJECTS
            .iter()
            .find(|(key, de, en)| {
                *key == wanted || de.to_lowercase() == wanted || en.to_lowercase() == wanted
            })
            .map(|(_, de, en)| match self.locale {
                Locale::De => (*de).to_owned(),
                Locale::En => (*en).to_owned(),
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    const DE: SubjectNames = SubjectNames { locale: Locale::De };
    const EN: SubjectNames = SubjectNames { locale: Locale::En };

    #[test]
    fn built_in_subjects_read_in_the_users_language() {
        assert_eq!(EN.subject("pe"), "PE");
        assert_eq!(DE.subject("pe"), "Sport");
        assert_eq!(EN.subject("Mathe"), "Math");
        assert_eq!(DE.subject("Robotik-AG"), "Robotik-AG");
        assert_eq!(EN.subject("wpu1"), "wpu1");
    }

    #[test]
    fn courses_translate_only_a_subject_name_or_a_title() {
        assert_eq!(EN.course("Herr Müller"), "Mr Müller");
        assert_eq!(DE.course("Herr Müller"), "Herr Müller");
        assert_eq!(EN.course("Informatik"), "Computer Science");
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
        let de = subjects(include_str!(
            "../../../client/src/i18n/locales/de/courses.json"
        ));
        let en = subjects(include_str!(
            "../../../client/src/i18n/locales/en/courses.json"
        ));

        let copy_de: BTreeMap<String, String> = BUILT_IN_SUBJECTS
            .iter()
            .map(|(key, de, _)| ((*key).to_owned(), (*de).to_owned()))
            .collect();
        let copy_en: BTreeMap<String, String> = BUILT_IN_SUBJECTS
            .iter()
            .map(|(key, _, en)| ((*key).to_owned(), (*en).to_owned()))
            .collect();
        assert_eq!(copy_de, de);
        assert_eq!(copy_en, en);
    }
}
