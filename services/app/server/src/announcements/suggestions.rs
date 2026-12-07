//! Evaluates a draft announcement with `gemini-decision-1` to suggest marking
//! it as important or entering a weekday schedule change (room change or
//! cancellation) instead.

use super::dto::AnnouncementSuggestionDto;
use crate::common::gemini::{DecisionQuestion, DecisionResponse, Gemini, InputContent};
use std::collections::BTreeMap;

const Q_IMPORTANT: &str = "should_be_important";
const Q_SCHEDULE_CHANGE: &str = "supported_schedule_change";

/// Ignore very short drafts so partial typing does not trigger noisy calls.
const MIN_CONTENT_CHARS: usize = 8;
const IMPORTANT_THRESHOLD: f64 = 0.75;
const SCHEDULE_CHANGE_THRESHOLD: f64 = 0.75;

pub async fn evaluate(
    gemini: &Gemini,
    content: &str,
    already_important: bool,
    can_manage_schedule_changes: bool,
) -> AnnouncementSuggestionDto {
    let trimmed = content.trim();
    if !gemini.classifier_configured() || trimmed.chars().count() < MIN_CONTENT_CHARS {
        return AnnouncementSuggestionDto::default();
    }

    let mut questions = BTreeMap::new();
    if !already_important {
        questions.insert(
            Q_IMPORTANT.to_owned(),
            DecisionQuestion::noul(
                "Does this short school group announcement carry urgent, time-sensitive, or \
                 high-impact information (such as same-day or next-day lesson cancellations, \
                 sudden room changes, deadline/exam changes, mandatory items to bring, or \
                 safety/weather notices) that warrants marking it as important?",
            ),
        );
    }

    if can_manage_schedule_changes {
        questions.insert(
            Q_SCHEDULE_CHANGE.to_owned(),
            DecisionQuestion::noul(
                "Is this announcement specifically about a room change or a cancellation of one \
                 or more regular school lessons on a weekday (Monday through Friday)? \
                 Answer true ONLY when it announces a weekday lesson cancellation or a weekday \
                 lesson room change. Answer false for weekend events (Saturday or Sunday), \
                 general school events, assemblies, field trips, extra events, homework, exams, \
                 teacher substitutions that do not cancel the lesson or change its room, or \
                 changes that only move a lesson without canceling it or changing its room.",
            ),
        );
    }

    if questions.is_empty() {
        return AnnouncementSuggestionDto::default();
    }

    match gemini
        .decide(vec![InputContent::text(trimmed)], questions)
        .await
    {
        Ok(response) => interpret(&response, already_important, can_manage_schedule_changes),
        Err(err) => {
            tracing::warn!("Gemini announcement suggestion failed: {err}");
            AnnouncementSuggestionDto::default()
        }
    }
}

fn interpret(
    response: &DecisionResponse,
    already_important: bool,
    can_manage_schedule_changes: bool,
) -> AnnouncementSuggestionDto {
    let suggest_schedule_change = can_manage_schedule_changes
        && response
            .noul(Q_SCHEDULE_CHANGE)
            .is_some_and(|(p, _)| p >= SCHEDULE_CHANGE_THRESHOLD);

    // Offering "mark as important" alongside "enter as schedule change" is
    // contradictory; the schedule change suggestion takes precedence.
    let suggest_important = !suggest_schedule_change
        && !already_important
        && response
            .noul(Q_IMPORTANT)
            .is_some_and(|(p, _)| p >= IMPORTANT_THRESHOLD);

    AnnouncementSuggestionDto {
        suggest_important,
        suggest_schedule_change,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::gemini::DecisionAnswer;

    fn response_with(entries: Vec<(&str, f64)>) -> DecisionResponse {
        DecisionResponse {
            answers: entries
                .into_iter()
                .map(|(k, p)| {
                    (
                        k.to_owned(),
                        DecisionAnswer::Noul {
                            noul: p,
                            confidence: p.max(1.0 - p),
                        },
                    )
                })
                .collect(),
            prompt_feedback: None,
        }
    }

    #[test]
    fn prefers_schedule_change_over_important() {
        let res = interpret(
            &response_with(vec![(Q_IMPORTANT, 0.88), (Q_SCHEDULE_CHANGE, 0.91)]),
            false,
            true,
        );
        assert!(!res.suggest_important);
        assert!(res.suggest_schedule_change);

        let only_important = interpret(
            &response_with(vec![(Q_IMPORTANT, 0.88), (Q_SCHEDULE_CHANGE, 0.20)]),
            false,
            true,
        );
        assert!(only_important.suggest_important);
        assert!(!only_important.suggest_schedule_change);
    }

    #[test]
    fn suppresses_suggestions_when_already_important_or_without_permission() {
        let res = interpret(
            &response_with(vec![(Q_IMPORTANT, 0.95), (Q_SCHEDULE_CHANGE, 0.95)]),
            true,
            false,
        );
        assert!(!res.suggest_important);
        assert!(!res.suggest_schedule_change);
    }

    #[test]
    fn ignores_low_confidence_signals() {
        let res = interpret(
            &response_with(vec![(Q_IMPORTANT, 0.60), (Q_SCHEDULE_CHANGE, 0.40)]),
            false,
            true,
        );
        assert!(!res.suggest_important);
        assert!(!res.suggest_schedule_change);
    }
}
