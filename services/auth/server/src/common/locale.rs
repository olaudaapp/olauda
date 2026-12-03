use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Locale {
    #[default]
    De,
    En,
    Es,
    Fr,
    Tr,
}

impl Locale {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::De => "de",
            Self::En => "en",
            Self::Es => "es",
            Self::Fr => "fr",
            Self::Tr => "tr",
        }
    }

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

    #[test]
    fn serialized_form_matches_as_str() {
        for locale in [Locale::De, Locale::En, Locale::Es, Locale::Fr, Locale::Tr] {
            assert_eq!(
                serde_json::to_value(locale).unwrap(),
                serde_json::json!(locale.as_str())
            );
        }
    }
}
