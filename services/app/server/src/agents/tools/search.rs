//! Finding tasks, notes and announcements by the words in them.

use super::Tools;
use crate::{
    announcements::service::AnnouncementService,
    error::{AppError, AppResult},
    items::{
        dto::ItemDto,
        service::{GetItemsFilter, ItemsService},
    },
    notes::{
        dto::{NoteSummaryDto, NotesQuery},
        service::NotesService,
    },
    schedule::subject_names::SubjectNames,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;
use utoipa::ToSchema;
use uuid::Uuid;

const MAX_QUERY_CHARS: usize = 100;
const MAX_HITS: usize = 30;
const EXCERPT_CHARS: usize = 200;
/// How much of the text an excerpt shows before the word it was found by.
const EXCERPT_LEAD_CHARS: usize = 60;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SearchArgs {
    /// Words that all have to appear, in any order. Parts of words count:
    /// "photo" finds "photosynthesis".
    #[schema(min_length = 1, max_length = 100)]
    pub query: String,
    /// All of the user's groups when left out.
    pub group_id: Option<Uuid>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentSearch {
    hits: Vec<AgentHit>,
    /// More was found than is listed; more words narrow it down.
    more: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
enum HitKind {
    Task,
    Note,
    Announcement,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentHit {
    kind: HitKind,
    id: Uuid,
    group_id: Uuid,
    group: String,
    /// Announcements have none.
    title: Option<String>,
    subject: Option<String>,
    course: Option<String>,
    /// When the task is due, the lesson of the note was, or the announcement
    /// was made.
    date: NaiveDate,
    /// The text around the first word found in it.
    excerpt: String,
}

/// Something found in one group, before its day there is known.
struct Match {
    kind: HitKind,
    id: Uuid,
    title: Option<String>,
    subject: Option<String>,
    course: Option<String>,
    excerpt: String,
    at: DateTime<Utc>,
    /// The day itself, where one is stored instead of a moment.
    day: Option<NaiveDate>,
}

/// The lowercase words of a search.
struct Words(Vec<String>);

impl Words {
    fn parse(query: &str) -> AppResult<Self> {
        if query.chars().count() > MAX_QUERY_CHARS {
            return Err(AppError::bad_request("Search for at most 100 characters."));
        }
        let words: Vec<String> = query.split_whitespace().map(str::to_lowercase).collect();
        if words.is_empty() {
            return Err(AppError::bad_request("Give a word to search for."));
        }
        Ok(Self(words))
    }

    /// Whether every word appears in one of the texts.
    fn all_in(&self, texts: &[&str]) -> bool {
        let texts: Vec<String> = texts.iter().map(|text| text.to_lowercase()).collect();
        self.0
            .iter()
            .all(|word| texts.iter().any(|text| text.contains(word.as_str())))
    }

    /// The part of the text around the first word found in it; its start when
    /// the words are elsewhere, such as in the title.
    fn excerpt(&self, text: &str) -> String {
        let lowercase = text.to_lowercase();
        let first = self
            .0
            .iter()
            .filter_map(|word| lowercase.find(word.as_str()))
            .min()
            .unwrap_or(0);
        // Lowercase text can be longer, so the word's place is counted in it.
        let mut lowercase_bytes = 0;
        let chars_before = text
            .chars()
            .take_while(|char| {
                lowercase_bytes += char.to_lowercase().map(char::len_utf8).sum::<usize>();
                lowercase_bytes <= first
            })
            .count();
        text.chars()
            .skip(chars_before.saturating_sub(EXCERPT_LEAD_CHARS))
            .take(EXCERPT_CHARS)
            .collect()
    }

    fn task(&self, item: ItemDto, names: SubjectNames) -> Option<Match> {
        let subject = names.subject(&item.subject_name);
        let course = item.course_name.as_deref().map(|name| names.course(name));
        self.all_in(&[
            &item.title,
            &item.description,
            &item.editor_note,
            &subject,
            course.as_deref().unwrap_or_default(),
        ])
        .then(|| Match {
            kind: HitKind::Task,
            id: item.id,
            excerpt: self.excerpt(&item.description),
            title: Some(item.title),
            subject: Some(subject),
            course,
            at: item.due_date,
            day: None,
        })
    }

    /// `text` is the note's full text if a word is in it.
    fn note(
        &self,
        note: NoteSummaryDto,
        text: Option<&String>,
        names: SubjectNames,
    ) -> Option<Match> {
        let subject = names.subject(&note.subject_name);
        let course = note.course_name.as_deref().map(|name| names.course(name));
        let text = text.unwrap_or(&note.excerpt);
        self.all_in(&[
            &note.title,
            text,
            &subject,
            course.as_deref().unwrap_or_default(),
        ])
        .then(|| Match {
            kind: HitKind::Note,
            id: note.id,
            excerpt: self.excerpt(text),
            title: Some(note.title),
            subject: Some(subject),
            course,
            at: note.created_at,
            day: note.lesson_date,
        })
    }
}

impl Tools<'_> {
    pub(super) async fn search(&self, args: SearchArgs) -> AppResult<impl Serialize> {
        let words = Words::parse(&args.query)?;
        let mut groups = self.open_groups().await?;
        if let Some(group_id) = args.group_id {
            // Refuses a group that is not the user's, as every tool does.
            self.group(group_id).await?;
            groups.retain(|group| group.id == group_id);
        }

        let mut hits = Vec::new();
        for group in groups {
            hits.extend(self.search_group(group.id, &group.name, &words).await?);
        }
        Ok(best_of(hits, &words))
    }

    async fn search_group(
        &self,
        group_id: Uuid,
        group: &str,
        words: &Words,
    ) -> AppResult<Vec<AgentHit>> {
        let items = ItemsService::from_state(self.state);
        let notes = NotesService::from_state(self.state);
        let announcements = AnnouncementService::from_state(self.state);
        let tasks = |archived| {
            let filter = GetItemsFilter {
                archived,
                personalized: true,
                ..GetItemsFilter::default()
            };
            items.get_items(group_id, self.user_id(), filter, false)
        };
        let (current, archived, notes, texts, announcements, names) = tokio::try_join!(
            tasks(false),
            tasks(true),
            notes.get_notes(
                group_id,
                self.user_id(),
                NotesQuery {
                    personalized: true,
                    ..NotesQuery::default()
                },
            ),
            notes.texts_containing(group_id, &words.0),
            announcements.list(group_id, self.user_id()),
            self.subject_names(),
        )?;

        let tasks = current
            .items
            .into_iter()
            .chain(archived.items)
            .filter_map(|item| words.task(item, names));
        let notes = notes.notes.into_iter().filter_map(|note| {
            let text = texts.get(&note.id);
            words.note(note, text, names)
        });
        let announcements = announcements
            .into_iter()
            .filter(|announcement| words.all_in(&[&announcement.content]))
            .map(|announcement| Match {
                kind: HitKind::Announcement,
                id: announcement.id,
                title: None,
                subject: None,
                course: None,
                excerpt: announcement.content,
                at: announcement.created_at,
                day: None,
            });
        let matches: Vec<Match> = tasks.chain(notes).chain(announcements).collect();
        let moments: Vec<DateTime<Utc>> = matches.iter().map(|found| found.at).collect();
        let local_days = self.local_dates(group_id, &moments).await?;

        Ok(matches
            .into_iter()
            .zip(local_days)
            .map(|(found, local_day)| AgentHit {
                kind: found.kind,
                id: found.id,
                group_id,
                group: group.to_owned(),
                title: found.title,
                subject: found.subject,
                course: found.course,
                date: found.day.unwrap_or(local_day),
                excerpt: found.excerpt,
            })
            .collect())
    }
}

/// What is about the words before what only mentions them, the latest first.
fn best_of(mut hits: Vec<AgentHit>, words: &Words) -> AgentSearch {
    hits.sort_by_cached_key(|hit| {
        let in_title = hit
            .title
            .as_deref()
            .is_some_and(|title| words.all_in(&[title]));
        Reverse((in_title, hit.date))
    });
    let more = hits.len() > MAX_HITS;
    hits.truncate(MAX_HITS);
    AgentSearch { hits, more }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(query: &str) -> Words {
        Words::parse(query).unwrap()
    }

    fn hit(title: &str, date: &str) -> AgentHit {
        AgentHit {
            kind: HitKind::Note,
            id: Uuid::nil(),
            group_id: Uuid::nil(),
            group: String::new(),
            title: Some(title.to_owned()),
            subject: None,
            course: None,
            date: date.parse().unwrap(),
            excerpt: String::new(),
        }
    }

    #[test]
    fn every_word_has_to_appear_somewhere_in_any_case() {
        let texts = ["Übung zur Photosynthese", "Biologie"];
        assert!(words("ÜBUNG").all_in(&texts));
        assert!(words("biologie photo").all_in(&texts));
        assert!(!words("photo chemie").all_in(&texts));
    }

    #[test]
    fn a_search_needs_a_word_and_an_end() {
        assert!(Words::parse("  ").is_err());
        assert!(Words::parse(&"x".repeat(MAX_QUERY_CHARS + 1)).is_err());
        assert!(Words::parse(&"ü".repeat(MAX_QUERY_CHARS)).is_ok());
    }

    #[test]
    fn an_excerpt_shows_the_word_it_was_found_by() {
        let text = format!("{}Zellatmung{}", "ä ".repeat(300), " ö".repeat(300));
        let excerpt = words("zellatmung").excerpt(&text);
        assert!(excerpt.contains("Zellatmung"));
        assert_eq!(excerpt.chars().count(), EXCERPT_CHARS);

        assert_eq!(words("title").excerpt("Only the text"), "Only the text");
        // This text is longer in lowercase.
        assert!(
            words("x")
                .excerpt(&format!("{}x", "İ".repeat(100)))
                .ends_with('x')
        );
    }

    #[test]
    fn titles_come_first_then_the_latest() {
        let found = best_of(
            vec![
                hit("Other", "2026-11-25"),
                hit("Cells", "2026-11-20"),
                hit("Cells again", "2026-11-23"),
            ],
            &words("cells"),
        );
        let titles: Vec<_> = found
            .hits
            .iter()
            .filter_map(|hit| hit.title.as_deref())
            .collect();
        assert_eq!(titles, ["Cells again", "Cells", "Other"]);
        assert!(!found.more);
    }

    #[test]
    fn a_long_list_is_cut_and_says_so() {
        let many = (0..=MAX_HITS).map(|_| hit("Cells", "2026-11-20")).collect();
        let found = best_of(many, &words("cells"));
        assert_eq!(found.hits.len(), MAX_HITS);
        assert!(found.more);
    }
}
