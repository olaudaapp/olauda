//! Tells the superadmins by push and email when something needs attention, by
//! the rules of their overview ([`attention`]), which nobody has open all day.
//! That a service is down is for a monitor outside the server to tell: nothing
//! in here could.

use super::{
    attention,
    dto::{AttentionItemDto, Concern},
};
use crate::{
    error::AppResult,
    identity::{service_api::AlertEmailDto, standing::superadmins},
    push,
    state::AppState,
};
use chrono::{DateTime, TimeDelta, Utc};
use reqwest::Method;
use serde::Deserialize;
use serde::de::{IntoDeserializer, value::Error as UnknownConcern};
use sqlx::{PgConnection, PgPool};
use std::time::Duration;

const CHECK_INTERVAL: Duration = Duration::from_secs(5 * 60);
/// How long a problem may be gone and still be the same one when it returns,
/// so a value that swings around its limit doesn't alert with every swing.
const SAME_PROBLEM: TimeDelta = TimeDelta::hours(1);
const REMINDER: TimeDelta = TimeDelta::days(1);
/// What fits on a lock screen.
const PUSH_LINES: usize = 4;

pub fn spawn(state: &AppState) {
    let state = state.clone();
    tokio::spawn(async move {
        loop {
            // Before the first check too: right after a deployment, what it
            // asks may still be starting.
            tokio::time::sleep(CHECK_INTERVAL).await;
            if let Err(e) = check(&state).await {
                tracing::warn!("Checking for alerts failed: {e}");
            }
        }
    });
}

/// Something that needs attention, followed from the first check that found
/// it until it is over.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Problem {
    concern: Concern,
    first_seen_at: DateTime<Utc>,
    last_seen_at: DateTime<Utc>,
    pushed_at: Option<DateTime<Utc>>,
    emailed_at: Option<DateTime<Utc>>,
}

/// A failed email leaves the problem due, so the next check tries again.
async fn check(state: &AppState) -> AppResult<()> {
    let mut found = attention::read(state).await;
    found.retain(|item| is_worth_an_alert(item.concern));
    let now = Utc::now();
    let mut problems = follow(load(&state.db).await?, &found, now);

    let mut tx = state.db.begin().await?;
    let due = take_due(&mut problems, &found, now, |problem| &mut problem.pushed_at);
    if !due.is_empty() {
        push::alert(&mut tx, &push_text(&lines(&due))).await?;
    }
    store(&mut tx, &problems).await?;
    tx.commit().await?;

    let due = take_due(&mut problems, &found, now, |problem| {
        &mut problem.emailed_at
    });
    if !due.is_empty() {
        let email = AlertEmailDto {
            recipients: superadmins(&state.db).await?,
            lines: lines(&due),
        };
        state
            .auth_server
            .execute(Method::POST, "/alert-emails", None, Some(&email))
            .await?;
        let mut tx = state.db.begin().await?;
        store(&mut tx, &problems).await?;
        tx.commit().await?;
    }
    Ok(())
}

/// What a superadmin switched on needs no alert, and the cache's hit ratio
/// covers so long a time that it would remind for days after it got better.
const fn is_worth_an_alert(concern: Concern) -> bool {
    !matches!(
        concern,
        Concern::Shutdown
            | Concern::RegistrationPaused
            | Concern::AppCacheHits
            | Concern::AuthCacheHits
    )
}

/// The problems there are after a check: those it found and those that may
/// still return.
fn follow(known: Vec<Problem>, found: &[AttentionItemDto], now: DateTime<Utc>) -> Vec<Problem> {
    let is_found = |concern: Concern| found.iter().any(|item| item.concern == concern);
    let mut problems: Vec<Problem> = known
        .into_iter()
        .filter_map(|problem| {
            if is_found(problem.concern) {
                return Some(Problem {
                    last_seen_at: now,
                    ..problem
                });
            }
            let was_told = problem.pushed_at.is_some() || problem.emailed_at.is_some();
            // Reports are decided, so the next one is news.
            let may_return = was_told
                && problem.concern != Concern::Reports
                && now - problem.last_seen_at < SAME_PROBLEM;
            may_return.then_some(problem)
        })
        .collect();
    for item in found {
        if problems.iter().all(|known| known.concern != item.concern) {
            problems.push(Problem {
                concern: item.concern,
                first_seen_at: now,
                last_seen_at: now,
                pushed_at: None,
                emailed_at: None,
            });
        }
    }
    problems
}

/// The items due to be told one of the two ways, which then count as told.
/// Only what an earlier check found as well is due: one bad moment is no
/// problem.
fn take_due<'a>(
    problems: &mut [Problem],
    found: &'a [AttentionItemDto],
    now: DateTime<Utc>,
    told_at: impl Fn(&mut Problem) -> &mut Option<DateTime<Utc>>,
) -> Vec<&'a AttentionItemDto> {
    let mut due = Vec::new();
    for item in found {
        let Some(problem) = problems
            .iter_mut()
            .find(|problem| problem.concern == item.concern)
        else {
            continue;
        };
        let is_confirmed = problem.first_seen_at < now;
        let has_reminders = problem.concern != Concern::Reports;
        let told_at = told_at(problem);
        if is_confirmed && told_at.is_none_or(|at| has_reminders && now - at >= REMINDER) {
            *told_at = Some(now);
            due.push(item);
        }
    }
    due
}

fn lines(items: &[&AttentionItemDto]) -> Vec<String> {
    items
        .iter()
        .map(|item| match &item.detail {
            Some(detail) => format!("{}: {detail}", item.title),
            None => item.title.clone(),
        })
        .collect()
}

fn push_text(lines: &[String]) -> String {
    let (shown, more) = lines.split_at(lines.len().min(PUSH_LINES));
    let mut text = shown.join("\n");
    if !more.is_empty() {
        text.push_str(&format!("\nAnd {} more", more.len()));
    }
    text
}

async fn load(db: &PgPool) -> AppResult<Vec<Problem>> {
    let rows = sqlx::query!(
        "SELECT concern, first_seen_at, last_seen_at, pushed_at, emailed_at FROM admin_alerts"
    )
    .fetch_all(db)
    .await?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            Some(Problem {
                concern: parse(&row.concern)?,
                first_seen_at: row.first_seen_at,
                last_seen_at: row.last_seen_at,
                pushed_at: row.pushed_at,
                emailed_at: row.emailed_at,
            })
        })
        .collect())
}

/// `None` for one only a later release knows, after going back to this one.
fn parse(concern: &str) -> Option<Concern> {
    let concern: Result<_, UnknownConcern> = Concern::deserialize(concern.into_deserializer());
    concern.ok()
}

/// Replaces the few rows there are.
async fn store(db: &mut PgConnection, problems: &[Problem]) -> AppResult<()> {
    sqlx::query!("DELETE FROM admin_alerts")
        .execute(&mut *db)
        .await?;
    for problem in problems {
        sqlx::query!(
            r#"INSERT INTO admin_alerts (concern, first_seen_at, last_seen_at, pushed_at, emailed_at)
               VALUES ($1, $2, $3, $4, $5)"#,
            problem.concern as Concern,
            problem.first_seen_at,
            problem.last_seen_at,
            problem.pushed_at,
            problem.emailed_at,
        )
        .execute(&mut *db)
        .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::super_admin::dto::AttentionArea;

    fn item(concern: Concern) -> AttentionItemDto {
        AttentionItemDto {
            concern,
            area: AttentionArea::Server,
            title: "Disk is at 93%".to_owned(),
            detail: None,
            urgent: true,
        }
    }

    /// What is pushed when the checks, 5 minutes apart, find these.
    fn pushed(checks: &[&[Concern]]) -> Vec<Vec<Concern>> {
        let mut problems = Vec::new();
        checks
            .iter()
            .scan(Utc::now(), |now, concerns| {
                *now += CHECK_INTERVAL;
                let found: Vec<_> = concerns.iter().copied().map(item).collect();
                problems = follow(std::mem::take(&mut problems), &found, *now);
                let due = take_due(&mut problems, &found, *now, |p| &mut p.pushed_at);
                Some(due.iter().map(|item| item.concern).collect())
            })
            .collect()
    }

    #[test]
    fn a_problem_is_told_once_a_second_check_finds_it() {
        use Concern::{Cpu, Disk};
        assert_eq!(
            pushed(&[&[Disk], &[Disk, Cpu], &[Disk], &[Disk, Cpu]]),
            [vec![], vec![Disk], vec![], vec![]]
        );
    }

    #[test]
    fn a_problem_that_comes_and_goes_is_told_once_an_hour_at_most() {
        use Concern::Cpu;
        let gone: &[Concern] = &[];
        let swinging = pushed(&[&[Cpu], &[Cpu], gone, &[Cpu], &[Cpu]]);
        assert_eq!(swinging.concat(), [Cpu]);

        let mut checks: Vec<&[Concern]> = vec![&[Cpu], &[Cpu]];
        checks.extend([gone; 13]);
        checks.extend([&[Cpu] as &[Concern]; 2]);
        assert_eq!(pushed(&checks).concat(), [Cpu, Cpu]);
    }

    #[test]
    fn a_lasting_problem_is_told_again_each_day_but_waiting_reports_are_not() {
        let a_day = 24 * 12;
        let all_day = vec![&[Concern::Disk, Concern::Reports] as &[Concern]; a_day + 2];
        assert_eq!(
            pushed(&all_day).concat(),
            [Concern::Disk, Concern::Reports, Concern::Disk]
        );
    }

    #[test]
    fn a_report_after_the_last_was_decided_is_news() {
        use Concern::Reports;
        assert_eq!(
            pushed(&[&[Reports], &[Reports], &[], &[Reports], &[Reports]]).concat(),
            [Reports, Reports]
        );
    }

    #[test]
    fn faults_are_told_before_the_work_that_waits() {
        use Concern::{Disk, Reports};
        assert_eq!(
            pushed(&[&[Reports], &[Disk, Reports], &[Disk, Reports]]),
            [vec![], vec![Reports], vec![Disk]]
        );
        let now = Utc::now();
        let found = [item(Disk), item(Reports)];
        let mut problems = follow(Vec::new(), &[item(Reports)], now - CHECK_INTERVAL);
        problems.extend(follow(Vec::new(), &[item(Disk)], now - CHECK_INTERVAL));
        let due = take_due(&mut problems, &found, now, |p| &mut p.pushed_at);
        assert_eq!(due, found.iter().collect::<Vec<_>>());
    }

    #[test]
    fn an_email_that_failed_is_still_due() {
        let now = Utc::now();
        let found = [item(Concern::Disk)];
        let known = follow(Vec::new(), &found, now - CHECK_INTERVAL);
        let mut problems = follow(known, &found, now);
        assert_eq!(
            take_due(&mut problems, &found, now, |p| &mut p.pushed_at).len(),
            1
        );
        assert_eq!(
            take_due(&mut problems, &found, now, |p| &mut p.emailed_at).len(),
            1
        );
    }

    #[test]
    fn a_push_says_how_many_more_there_are() {
        let lines: Vec<_> = (1..=6).map(|n| format!("Problem {n}")).collect();
        assert_eq!(
            push_text(&lines),
            "Problem 1\nProblem 2\nProblem 3\nProblem 4\nAnd 2 more"
        );
        assert_eq!(push_text(&lines[..1]), "Problem 1");
    }

    #[test]
    fn stored_concerns_are_read_back_unless_a_later_release_wrote_them() {
        assert_eq!(parse("emailsMonth"), Some(Concern::EmailsMonth));
        assert_eq!(parse("moonPhase"), None);
    }
}
