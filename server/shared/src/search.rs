//! Free-text search as both servers run it against Postgres.

use uuid::Uuid;

/// Turns free text into an `ILIKE` substring pattern. The wildcards are
/// escaped so a search for `50%` matches literally instead of everything.
pub fn contains_pattern(search: &str) -> String {
    let mut pattern = String::with_capacity(search.len() + 2);
    pattern.push('%');
    for c in search.chars() {
        if matches!(c, '%' | '_' | '\\') {
            pattern.push('\\');
        }
        pattern.push(c);
    }
    pattern.push('%');
    pattern
}

/// Normalises an optional search parameter: blank input means "no search".
pub fn search_term(raw: Option<&str>) -> Option<&str> {
    raw.map(str::trim).filter(|s| !s.is_empty())
}

/// Splits a search into the text pattern and, when it is one, the exact id.
pub fn search_params(raw: Option<&str>) -> (Option<String>, Option<Uuid>) {
    let term = search_term(raw);
    (
        term.map(contains_pattern),
        term.and_then(|t| Uuid::parse_str(t).ok()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contains_pattern_escapes_wildcards() {
        assert_eq!(contains_pattern("abc"), "%abc%");
        assert_eq!(contains_pattern("50%_a\\b"), "%50\\%\\_a\\\\b%");
    }

    #[test]
    fn blank_search_is_ignored() {
        assert_eq!(search_term(Some("  ")), None);
        assert_eq!(search_term(Some(" max ")), Some("max"));
        assert_eq!(search_term(None), None);
    }
}
