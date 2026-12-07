//! Semantic duplicate detection for new tasks via `gemini-decision-1`.
//!
//! Works alongside the exact SQL check:
//! - Catches duplicates that SQL misses (reworded titles, slightly different
//!   due dates, missing task type, or custom vs. group subject name).
//! - Dismisses SQL matches as false positives when the model is highly
//!   confident two tasks on the same day are distinct assignments or exams.

use crate::{
    common::gemini::{DecisionQuestion, DecisionResponse, Gemini, InputContent},
    items::category::{ItemCategory, ItemType},
};
use chrono::{DateTime, Utc};
use std::collections::BTreeMap;
use uuid::Uuid;

const Q_MATCH: &str = "matching_task";
const Q_IS_DUPLICATE: &str = "is_duplicate";
const Q_SQL_MATCH_IS_DUPLICATE: &str = "sql_match_is_duplicate";
const NONE_OPTION: &str = "none";

/// Confidence needed to flag a duplicate that SQL did not catch (or pick a
/// specific candidate).
const DUPLICATE_THRESHOLD: f64 = 0.75;
/// At or below this duplicate probability (≥80% confident they are distinct),
/// a SQL same-subject/same-day hit is disregarded as a false positive.
const FALSE_POSITIVE_MAX_PROB: f64 = 0.20;
const OVERALL_FALSE_POSITIVE_MAX_PROB: f64 = 0.25;

pub struct DraftTask<'a> {
    pub category: ItemCategory,
    pub item_type: Option<ItemType>,
    pub title: &'a str,
    pub subject_name: &'a str,
    pub course_name: Option<&'a str>,
    pub description: &'a str,
    pub due_date: DateTime<Utc>,
}

pub struct CandidateTask {
    pub id: Uuid,
    pub category: ItemCategory,
    pub item_type: Option<ItemType>,
    pub title: String,
    pub subject_name: String,
    pub course_name: Option<String>,
    pub description: String,
    pub due_date: DateTime<Utc>,
}

/// Decides whether `draft` duplicates one of `candidates`, combining
/// `sql_duplicate_id` with calibrated `gemini-decision-1` probabilities.
pub async fn find_duplicate(
    gemini: &Gemini,
    draft: &DraftTask<'_>,
    candidates: &[CandidateTask],
    sql_duplicate_id: Option<Uuid>,
) -> Option<Uuid> {
    if !gemini.classifier_configured() || candidates.is_empty() {
        return sql_duplicate_id;
    }

    let (prompt, choice_criteria, sql_key) = build_prompt(draft, candidates, sql_duplicate_id);

    let mut questions = BTreeMap::new();
    questions.insert(
        Q_MATCH.to_owned(),
        DecisionQuestion::choice(
            "Which existing candidate task, if any, describes the same school assignment or exam \
             as the new task? Treat paraphrased titles, slightly shifted due dates, omitted task \
             types, or equivalent subject names (e.g. 'math' vs 'Mathe') as duplicates when they \
             refer to the same piece of work. Choose 'none' when the new task is a distinct task.",
            choice_criteria,
        ),
    );
    questions.insert(
        Q_IS_DUPLICATE.to_owned(),
        DecisionQuestion::noul(
            "Is the new task a duplicate of one of the existing candidate tasks (meaning a classmate \
             already posted the same homework, worksheet, project, presentation, or exam)?",
        ),
    );
    if let Some(ref key) = sql_key {
        questions.insert(
            Q_SQL_MATCH_IS_DUPLICATE.to_owned(),
            DecisionQuestion::noul(format!(
                "Are the new task and candidate '{key}' genuinely the same assignment or exam \
                 (a duplicate)? Answer false if they are two separate tasks that happen to share \
                 the same subject and due date (for example, vocabulary study vs. a math worksheet \
                 or two different exercises)."
            )),
        );
    }

    match gemini
        .decide(vec![InputContent::text(prompt)], questions)
        .await
    {
        Ok(response) => resolve(&response, candidates, sql_duplicate_id),
        Err(err) => {
            tracing::warn!("Gemini duplicate check failed; falling back to SQL match: {err}");
            sql_duplicate_id
        }
    }
}

fn build_prompt(
    draft: &DraftTask<'_>,
    candidates: &[CandidateTask],
    sql_duplicate_id: Option<Uuid>,
) -> (String, Vec<(String, String)>, Option<String>) {
    let mut text = String::from("NEW TASK BEING CREATED:\n");
    append_task(
        &mut text,
        "new",
        draft.category,
        draft.item_type,
        draft.subject_name,
        draft.course_name,
        draft.due_date,
        draft.title,
        draft.description,
    );
    text.push_str("\nEXISTING CANDIDATE TASKS IN THIS GROUP:\n");

    let mut criteria = Vec::with_capacity(candidates.len() + 1);
    criteria.push((
        NONE_OPTION.to_owned(),
        "None of the existing tasks is a duplicate; the new task is distinct.".to_owned(),
    ));

    let mut sql_key = None;
    for (idx, candidate) in candidates.iter().enumerate() {
        let key = candidate_key(idx);
        if sql_duplicate_id == Some(candidate.id) {
            sql_key = Some(key.clone());
        }
        append_task(
            &mut text,
            &key,
            candidate.category,
            candidate.item_type,
            &candidate.subject_name,
            candidate.course_name.as_deref(),
            candidate.due_date,
            &candidate.title,
            &candidate.description,
        );
        criteria.push((
            key,
            format!(
                "Matches candidate '{}': {} ({}, due {})",
                candidate_key(idx),
                candidate.title,
                candidate.subject_name,
                candidate.due_date.format("%Y-%m-%d")
            ),
        ));
    }

    (text, criteria, sql_key)
}

#[expect(
    clippy::too_many_arguments,
    reason = "formats the fields of one task into the prompt"
)]
fn append_task(
    out: &mut String,
    label: &str,
    category: ItemCategory,
    item_type: Option<ItemType>,
    subject: &str,
    course: Option<&str>,
    due_date: DateTime<Utc>,
    title: &str,
    description: &str,
) {
    use std::fmt::Write;
    let _ = writeln!(
        out,
        "[{label}] category={}, type={}, subject={}, course={}, due={}, title={:?}, description={:?}",
        category.as_str(),
        item_type.map_or("unspecified", ItemType::as_str),
        subject,
        course.unwrap_or("all"),
        due_date.format("%Y-%m-%d"),
        title,
        description.trim()
    );
}

fn candidate_key(index: usize) -> String {
    format!("c{index}")
}

fn candidate_id_for_key(key: &str, candidates: &[CandidateTask]) -> Option<Uuid> {
    let idx: usize = key.strip_prefix('c')?.parse().ok()?;
    candidates.get(idx).map(|c| c.id)
}

fn resolve(
    response: &DecisionResponse,
    candidates: &[CandidateTask],
    sql_duplicate_id: Option<Uuid>,
) -> Option<Uuid> {
    let is_dup_prob = response.noul(Q_IS_DUPLICATE).map(|(p, _)| p);

    if let Some((choice, confidence)) = response.choice(Q_MATCH)
        && choice != NONE_OPTION
        && confidence >= DUPLICATE_THRESHOLD
        && is_dup_prob.is_none_or(|p| p >= DUPLICATE_THRESHOLD)
        && let Some(matched_id) = candidate_id_for_key(choice, candidates)
    {
        return Some(matched_id);
    }

    if let Some(sql_id) = sql_duplicate_id {
        let sql_is_false_positive = response
            .noul(Q_SQL_MATCH_IS_DUPLICATE)
            .is_some_and(|(p, _)| p <= FALSE_POSITIVE_MAX_PROB)
            && is_dup_prob.is_some_and(|p| p <= OVERALL_FALSE_POSITIVE_MAX_PROB);

        if sql_is_false_positive {
            return None;
        }
        return Some(sql_id);
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::gemini::DecisionAnswer;
    use std::collections::HashMap;

    fn sample_candidates() -> Vec<CandidateTask> {
        vec![
            CandidateTask {
                id: Uuid::from_u128(1),
                category: ItemCategory::Assignment,
                item_type: Some(ItemType::Homework),
                title: "S. 42 Nr. 1-3".to_owned(),
                subject_name: "math".to_owned(),
                course_name: None,
                description: String::new(),
                due_date: Utc::now(),
            },
            CandidateTask {
                id: Uuid::from_u128(2),
                category: ItemCategory::Assignment,
                item_type: None,
                title: "Worksheet derivatives".to_owned(),
                subject_name: "Mathe".to_owned(),
                course_name: None,
                description: String::new(),
                due_date: Utc::now(),
            },
        ]
    }

    fn response_with(entries: Vec<(&str, DecisionAnswer)>) -> DecisionResponse {
        DecisionResponse {
            answers: entries
                .into_iter()
                .map(|(k, v)| (k.to_owned(), v))
                .collect(),
            prompt_feedback: None,
        }
    }

    #[test]
    fn finds_duplicate_missed_by_sql_at_high_confidence() {
        let candidates = sample_candidates();
        let response = response_with(vec![
            (
                Q_MATCH,
                DecisionAnswer::Choice {
                    choice: "c1".to_owned(),
                    confidence: 0.88,
                    probabilities: HashMap::new(),
                },
            ),
            (
                Q_IS_DUPLICATE,
                DecisionAnswer::Noul {
                    noul: 0.90,
                    confidence: 0.90,
                },
            ),
        ]);

        assert_eq!(
            resolve(&response, &candidates, None),
            Some(candidates[1].id)
        );
    }

    #[test]
    fn disregards_sql_false_positive_at_high_confidence() {
        let candidates = sample_candidates();
        let response = response_with(vec![
            (
                Q_MATCH,
                DecisionAnswer::Choice {
                    choice: NONE_OPTION.to_owned(),
                    confidence: 0.91,
                    probabilities: HashMap::new(),
                },
            ),
            (
                Q_IS_DUPLICATE,
                DecisionAnswer::Noul {
                    noul: 0.08,
                    confidence: 0.92,
                },
            ),
            (
                Q_SQL_MATCH_IS_DUPLICATE,
                DecisionAnswer::Noul {
                    noul: 0.06,
                    confidence: 0.94,
                },
            ),
        ]);

        assert_eq!(
            resolve(&response, &candidates, Some(candidates[0].id)),
            None
        );
    }

    #[test]
    fn keeps_sql_match_when_model_is_uncertain() {
        let candidates = sample_candidates();
        let response = response_with(vec![
            (
                Q_MATCH,
                DecisionAnswer::Choice {
                    choice: NONE_OPTION.to_owned(),
                    confidence: 0.55,
                    probabilities: HashMap::new(),
                },
            ),
            (
                Q_IS_DUPLICATE,
                DecisionAnswer::Noul {
                    noul: 0.45,
                    confidence: 0.55,
                },
            ),
            (
                Q_SQL_MATCH_IS_DUPLICATE,
                DecisionAnswer::Noul {
                    noul: 0.48,
                    confidence: 0.52,
                },
            ),
        ]);

        assert_eq!(
            resolve(&response, &candidates, Some(candidates[0].id)),
            Some(candidates[0].id)
        );
    }
}
