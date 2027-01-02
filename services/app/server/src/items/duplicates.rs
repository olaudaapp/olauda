//! Whether a new task is in the group already: by the exact SQL check, refined
//! via `gemini-decision-2` where that may process the task.
//!
//! The semantic screening:
//! - Catches duplicates that SQL misses (reworded titles, slightly different
//!   due dates, missing task type, or custom vs. group subject name).
//! - Dismisses SQL matches as false positives when the model is highly
//!   confident two tasks on the same day are distinct assignments or exams.

use crate::{
    common::gemini::{DecisionQuestion, DecisionResponse, Gemini, InputContent},
    error::AppResult,
    items::{
        category::{ItemCategory, ItemType},
        subject::ResolvedSubject,
    },
};
use chrono::{DateTime, Utc};
use sqlx::PgPool;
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

/// A task about to be added to a group.
pub struct NewTask<'a> {
    pub category: ItemCategory,
    pub item_type: Option<ItemType>,
    pub title: &'a str,
    pub subject: &'a ResolvedSubject,
    pub description: &'a str,
    pub due_date: DateTime<Utc>,
}

/// A task as the model compares it.
struct TaskText {
    category: ItemCategory,
    item_type: Option<ItemType>,
    title: String,
    subject_name: String,
    course_name: Option<String>,
    description: String,
    due_date: DateTime<Utc>,
}

struct Candidate {
    id: Uuid,
    task: TaskText,
}

/// The group's task that `task` would duplicate. Without `gemini`, which may
/// not process the tasks of every group and member, only the exact check runs.
pub async fn find_duplicate(
    db: &PgPool,
    gemini: Option<&Gemini>,
    tenant_id: Uuid,
    task: &NewTask<'_>,
) -> AppResult<Option<Uuid>> {
    let exact = same_subject_and_day(db, tenant_id, task).await?;
    let Some(gemini) = gemini.filter(|gemini| gemini.classifier_configured()) else {
        return Ok(exact);
    };

    let (candidates, (subject_name, course_name)) = tokio::try_join!(
        due_around(db, tenant_id, task, exact),
        names_of(db, task.subject),
    )?;
    let draft = TaskText {
        category: task.category,
        item_type: task.item_type,
        title: task.title.to_owned(),
        subject_name,
        course_name,
        description: task.description.to_owned(),
        due_date: task.due_date,
    };
    Ok(screen(gemini, &draft, &candidates, exact).await)
}

/// Assignments with different types (e.g. homework vs Dalton) are distinct,
/// whereas two exams for the same subject on the same day always count.
async fn same_subject_and_day(
    db: &PgPool,
    tenant_id: Uuid,
    task: &NewTask<'_>,
) -> AppResult<Option<Uuid>> {
    Ok(sqlx::query_scalar!(
        r#"SELECT i.id FROM items i
           JOIN groups g ON g.id = i.tenant_id
           WHERE i.tenant_id = $1
             AND i.visible_to IS NULL
             AND i.category = $2
             AND ($2 = 'exam' OR i.type IS NOT DISTINCT FROM $7)
             AND i.subject_id IS NOT DISTINCT FROM $3
             AND i.course_id IS NOT DISTINCT FROM $4
             AND lower(i.custom_subject) IS NOT DISTINCT FROM lower($5)
             AND (i.due_date AT TIME ZONE g.time_zone)::date = ($6 AT TIME ZONE g.time_zone)::date
           LIMIT 1"#,
        tenant_id,
        task.category.as_str(),
        task.subject.subject_id(),
        task.subject.course_id(),
        task.subject.custom_name(),
        task.due_date,
        task.item_type.map(ItemType::as_str)
    )
    .fetch_optional(db)
    .await?)
}

/// The group's tasks due within two weeks of the new one, nearest first, after
/// the `exact` match.
async fn due_around(
    db: &PgPool,
    tenant_id: Uuid,
    task: &NewTask<'_>,
    exact: Option<Uuid>,
) -> AppResult<Vec<Candidate>> {
    let rows = sqlx::query!(
        r#"SELECT i.id, i.category AS "category: ItemCategory",
                  i.type AS "type: ItemType", i.title,
                  COALESCE(s.name, i.custom_subject) AS "subject_name!",
                  c.name AS "course_name?",
                  COALESCE(i.description, '') AS "description!",
                  i.due_date AS "due_date!"
           FROM items i
           LEFT JOIN subjects s ON s.id = i.subject_id
           LEFT JOIN courses c ON c.id = i.course_id
           WHERE i.tenant_id = $1
             AND i.visible_to IS NULL
             AND i.category = $2
             AND (
                 ($4::uuid IS NOT NULL AND i.id = $4)
                 OR (i.due_date >= $3::timestamptz - interval '14 days'
                     AND i.due_date <= $3::timestamptz + interval '14 days')
             )
           ORDER BY COALESCE(i.id = $4, false) DESC,
                    abs(extract(epoch FROM (i.due_date - $3::timestamptz))) ASC
           LIMIT 30"#,
        tenant_id,
        task.category.as_str(),
        task.due_date,
        exact
    )
    .fetch_all(db)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| Candidate {
            id: row.id,
            task: TaskText {
                category: row.category,
                item_type: row.r#type,
                title: row.title,
                subject_name: row.subject_name,
                course_name: row.course_name,
                description: row.description,
                due_date: row.due_date,
            },
        })
        .collect())
}

/// What the subject and its course are called.
async fn names_of(db: &PgPool, subject: &ResolvedSubject) -> AppResult<(String, Option<String>)> {
    let ResolvedSubject::Group {
        subject_id,
        course_id,
    } = subject
    else {
        return Ok((subject.custom_name().unwrap_or_default().to_owned(), None));
    };
    let names = sqlx::query!(
        r#"SELECT s.name AS subject_name, c.name AS "course_name?"
           FROM subjects s
           LEFT JOIN courses c ON c.subject_id = s.id AND c.id = $2
           WHERE s.id = $1"#,
        subject_id,
        *course_id
    )
    .fetch_optional(db)
    .await?;
    Ok(names
        .map(|names| (names.subject_name, names.course_name))
        .unwrap_or_default())
}

/// Decides whether `draft` duplicates one of `candidates`, combining
/// `sql_duplicate_id` with calibrated `gemini-decision-2` probabilities.
async fn screen(
    gemini: &Gemini,
    draft: &TaskText,
    candidates: &[Candidate],
    sql_duplicate_id: Option<Uuid>,
) -> Option<Uuid> {
    if candidates.is_empty() {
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
    draft: &TaskText,
    candidates: &[Candidate],
    sql_duplicate_id: Option<Uuid>,
) -> (String, Vec<(String, String)>, Option<String>) {
    let mut text = String::from("NEW TASK BEING CREATED:\n");
    append_task(&mut text, "new", draft);
    text.push_str("\nEXISTING CANDIDATE TASKS IN THIS GROUP:\n");

    let mut criteria = Vec::with_capacity(candidates.len() + 1);
    criteria.push((
        NONE_OPTION.to_owned(),
        "None of the existing tasks is a duplicate; the new task is distinct.".to_owned(),
    ));

    let mut sql_key = None;
    for (idx, Candidate { id, task }) in candidates.iter().enumerate() {
        let key = candidate_key(idx);
        if sql_duplicate_id == Some(*id) {
            sql_key = Some(key.clone());
        }
        append_task(&mut text, &key, task);
        let criterion = format!(
            "Matches candidate '{key}': {} ({}, due {})",
            task.title,
            task.subject_name,
            task.due_date.format("%Y-%m-%d")
        );
        criteria.push((key, criterion));
    }

    (text, criteria, sql_key)
}

fn append_task(out: &mut String, label: &str, task: &TaskText) {
    use std::fmt::Write;
    let _ = writeln!(
        out,
        "[{label}] category={}, type={}, subject={}, course={}, due={}, title={:?}, description={:?}",
        task.category.as_str(),
        task.item_type.map_or("unspecified", ItemType::as_str),
        task.subject_name,
        task.course_name.as_deref().unwrap_or("all"),
        task.due_date.format("%Y-%m-%d"),
        task.title,
        task.description.trim()
    );
}

fn candidate_key(index: usize) -> String {
    format!("c{index}")
}

fn candidate_id_for_key(key: &str, candidates: &[Candidate]) -> Option<Uuid> {
    let idx: usize = key.strip_prefix('c')?.parse().ok()?;
    candidates.get(idx).map(|c| c.id)
}

fn resolve(
    response: &DecisionResponse,
    candidates: &[Candidate],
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

    fn sample_candidates() -> Vec<Candidate> {
        let task = |item_type, title: &str, subject_name: &str| TaskText {
            category: ItemCategory::Assignment,
            item_type,
            title: title.to_owned(),
            subject_name: subject_name.to_owned(),
            course_name: None,
            description: String::new(),
            due_date: Utc::now(),
        };
        vec![
            Candidate {
                id: Uuid::from_u128(1),
                task: task(Some(ItemType::Homework), "S. 42 Nr. 1-3", "math"),
            },
            Candidate {
                id: Uuid::from_u128(2),
                task: task(None, "Worksheet derivatives", "Mathe"),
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
