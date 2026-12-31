//! What an announcement would do better as, asked before it is published.
//!
//! `gemini-decision-2` tells in one pass whether it may be about the schedule
//! and whether it sounds important. Only what may be about the schedule goes
//! on to `schedule_changes`, which finds the exact changes or none at all.

use super::{
    dto::{AnnouncementSuggestionDto, SuggestedScheduleChangesDto},
    schedule_changes::ScheduleAhead,
};
use crate::{
    common::{
        gemini::{DecisionQuestion, DecisionResponse, InputContent},
        permission::Permission,
    },
    error::AppResult,
    identity::extractors::TenantContext,
    state::AppState,
};
use std::{collections::BTreeMap, net::IpAddr};

const Q_IMPORTANT: &str = "should_be_important";
const Q_SCHEDULE_CHANGE: &str = "changes_schedule";

/// Ignore very short drafts so partial typing does not trigger noisy calls.
const MIN_CONTENT_CHARS: usize = 8;
const IMPORTANT_THRESHOLD: f64 = 0.75;
/// Low, since the schedule itself decides afterwards: a wrong yes costs a
/// moment, a wrong no the suggestion.
const SCHEDULE_CHANGE_THRESHOLD: f64 = 0.4;

pub async fn suggest(
    s: &AppState,
    tc: &TenantContext,
    ip: Option<IpAddr>,
    announcement: &str,
    already_important: bool,
) -> AnnouncementSuggestionDto {
    let questions = questions(
        already_important,
        tc.can(Permission::ManageScheduleChanges) && s.gemini.generation_configured(),
    );
    if !s.gemini.classifier_configured()
        || announcement.chars().count() < MIN_CONTENT_CHARS
        || questions.is_empty()
    {
        return AnnouncementSuggestionDto::default();
    }

    let signals = match s
        .gemini
        .decide(vec![InputContent::text(announcement)], questions)
        .await
    {
        Ok(response) => Signals::of(&response),
        Err(err) => {
            tracing::warn!("Gemini announcement suggestion failed: {err}");
            return AnnouncementSuggestionDto::default();
        }
    };

    let changes = if signals.may_change_schedule {
        schedule_changes_in(announcement, s, tc, ip)
            .await
            .unwrap_or_else(|err| {
                tracing::warn!("Finding an announcement's schedule changes failed: {err}");
                None
            })
    } else {
        None
    };
    signals.suggestion(changes)
}

async fn schedule_changes_in(
    announcement: &str,
    s: &AppState,
    tc: &TenantContext,
    ip: Option<IpAddr>,
) -> AppResult<Option<SuggestedScheduleChangesDto>> {
    let is_limited = !tc.is_superadmin
        && s.schedule_suggestion_limits
            .check(tc.user.user_id, ip)
            .is_err();
    if is_limited {
        return Ok(None);
    }
    match ScheduleAhead::load(s, tc.tenant_id, tc.user.user_id).await? {
        Some(schedule) => Ok(schedule.changes_in(announcement, &s.gemini).await),
        None => Ok(None),
    }
}

fn questions(
    already_important: bool,
    may_enter_changes: bool,
) -> BTreeMap<String, DecisionQuestion> {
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
    if may_enter_changes {
        questions.insert(
            Q_SCHEDULE_CHANGE.to_owned(),
            DecisionQuestion::noul_with_criteria(
                "Does this announcement to a school class say that lessons on some day differ \
                 from the usual timetable?",
                "A lesson or a part of the school day is cancelled, takes place after all, is in \
                 another room, at another time, on another day or replaced by another subject; \
                 school starts later or ends earlier; a day has no school or none of its usual \
                 lessons; or the lessons of a day are shortened.",
                "The lessons take place as usual: it is only about homework, exams, things to \
                 bring, deadlines, events outside of lessons, a substitute teacher, or \
                 something that is not about lessons at all.",
            ),
        );
    }
    questions
}

/// What the classifier makes of an announcement.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Signals {
    may_change_schedule: bool,
    sounds_important: bool,
}

impl Signals {
    /// A question that was not asked is answered with no.
    fn of(response: &DecisionResponse) -> Self {
        let is_at_least = |question, threshold| {
            response
                .noul(question)
                .is_some_and(|(probability, _)| probability >= threshold)
        };
        Self {
            may_change_schedule: is_at_least(Q_SCHEDULE_CHANGE, SCHEDULE_CHANGE_THRESHOLD),
            sounds_important: is_at_least(Q_IMPORTANT, IMPORTANT_THRESHOLD),
        }
    }

    /// Two questions in a row would be one too many, so changes of the
    /// schedule go ahead of marking the announcement as important.
    fn suggestion(self, changes: Option<SuggestedScheduleChangesDto>) -> AnnouncementSuggestionDto {
        AnnouncementSuggestionDto {
            suggest_important: self.sounds_important && changes.is_none(),
            suggest_schedule_change: changes
                .as_ref()
                .is_some_and(|changes| changes.replaces_announcement),
            schedule_changes: changes,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::gemini::DecisionAnswer;

    fn signals(entries: &[(&str, f64)]) -> Signals {
        Signals::of(&DecisionResponse {
            answers: entries
                .iter()
                .map(|(question, probability)| {
                    (
                        (*question).to_owned(),
                        DecisionAnswer::Noul {
                            noul: *probability,
                            confidence: probability.max(1.0 - probability),
                        },
                    )
                })
                .collect(),
            prompt_feedback: None,
        })
    }

    fn changes(replaces_announcement: bool) -> SuggestedScheduleChangesDto {
        SuggestedScheduleChangesDto {
            lessons: Vec::new(),
            days_off: Vec::new(),
            short_days: Vec::new(),
            replaces_announcement,
        }
    }

    #[test]
    fn only_what_the_author_may_do_and_has_not_done_is_asked_about() {
        let asked = |already_important, may_enter_changes| -> Vec<String> {
            questions(already_important, may_enter_changes)
                .into_keys()
                .collect()
        };
        assert_eq!(asked(false, true), [Q_SCHEDULE_CHANGE, Q_IMPORTANT]);
        assert_eq!(asked(true, true), [Q_SCHEDULE_CHANGE]);
        assert_eq!(asked(false, false), [Q_IMPORTANT]);
        assert!(asked(true, false).is_empty());
    }

    #[test]
    fn the_schedule_is_looked_at_on_a_hunch_but_importance_takes_more() {
        let unsure = signals(&[(Q_IMPORTANT, 0.6), (Q_SCHEDULE_CHANGE, 0.5)]);
        assert!(unsure.may_change_schedule);
        assert!(!unsure.sounds_important);

        let nothing = signals(&[(Q_IMPORTANT, 0.1), (Q_SCHEDULE_CHANGE, 0.1)]);
        assert!(!nothing.may_change_schedule);
        assert!(!signals(&[]).may_change_schedule);
    }

    #[test]
    fn schedule_changes_go_ahead_of_marking_as_important() {
        let both = signals(&[(Q_IMPORTANT, 0.9), (Q_SCHEDULE_CHANGE, 0.9)]);

        let found = both.suggestion(Some(changes(true)));
        assert!(found.schedule_changes.is_some());
        assert!(!found.suggest_important);

        // The schedule turned out to have nothing to change.
        let false_alarm = both.suggestion(None);
        assert!(false_alarm.schedule_changes.is_none());
        assert!(false_alarm.suggest_important);
    }

    #[test]
    fn older_apps_are_not_sent_away_from_an_announcement_that_is_needed() {
        let signals = signals(&[(Q_SCHEDULE_CHANGE, 0.9)]);
        let suggests = |replaces| {
            signals
                .suggestion(Some(changes(replaces)))
                .suggest_schedule_change
        };
        assert!(suggests(true));
        assert!(!suggests(false));
    }
}
