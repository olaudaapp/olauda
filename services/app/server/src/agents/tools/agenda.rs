//! What is ahead of the user in all of their groups at once.

use super::{
    Tools,
    groups::AgentAnnouncement,
    schedule::{AgentDays, last_of},
    tasks::{AgentTask, TaskFilter},
};
use crate::{
    common::school_week::today_at_school,
    error::{AppError, AppResult},
    items::category::ItemCategory,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

/// A week, less than get_day covers, since every group adds its own days.
const MAX_AGENDA_DAYS: u8 = 7;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct GetAgendaArgs {
    /// The first day, `YYYY-MM-DD`; today when left out.
    pub date: Option<NaiveDate>,
    /// How many days from there; one when left out.
    #[schema(minimum = 1, maximum = 7)]
    pub days: Option<u8>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentGroupAgenda {
    group_id: Uuid,
    group: String,
    #[serde(flatten)]
    days: AgentDays,
    /// Assignments due before the first day that the user has not completed.
    overdue_tasks: Vec<AgentTask>,
    unread_announcements: Vec<AgentAnnouncement>,
}

impl Tools<'_> {
    pub(super) async fn get_agenda(&self, args: GetAgendaArgs) -> AppResult<impl Serialize> {
        let day_count = args.days.unwrap_or(1);
        if !(1..=MAX_AGENDA_DAYS).contains(&day_count) {
            return Err(AppError::bad_request("days must be between 1 and 7."));
        }

        let (marks, names) = tokio::try_join!(self.task_marks(), self.subject_names())?;

        // One group after the other: together they could take every
        // connection to the database.
        let mut agendas = Vec::new();
        for group in self.open_groups().await? {
            let first = match args.date {
                Some(date) => date,
                None => today_at_school(&self.state.db, group.id).await?,
            };
            let still_open = TaskFilter {
                due_until: Some(last_of(first, day_count)),
                completed: Some(false),
                ..TaskFilter::default()
            };
            let (mut days, tasks, mut announcements) = tokio::try_join!(
                self.days_of(group.id, first, day_count, names),
                self.tasks_of(group.id, still_open, &marks, names),
                self.announcements_of(group.id),
            )?;
            announcements.retain(|announcement| !announcement.read);
            let (due, overdue_tasks) = due_and_overdue(tasks, first);
            days.list_due(due);

            agendas.push(AgentGroupAgenda {
                group_id: group.id,
                group: group.name,
                days,
                overdue_tasks,
                unread_announcements: announcements,
            });
        }
        Ok(agendas)
    }
}

/// Splits open tasks into those due from `first` on and the assignments
/// missed before it. An exam that is over leaves nothing to do.
fn due_and_overdue(tasks: Vec<AgentTask>, first: NaiveDate) -> (Vec<AgentTask>, Vec<AgentTask>) {
    let (due, mut past): (Vec<_>, Vec<_>) = tasks
        .into_iter()
        .partition(|task| task.last_due_date() >= first);
    past.retain(|task| task.category == ItemCategory::Assignment);
    (due, past)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::tools::tasks::tests::task;

    #[test]
    fn only_missed_assignments_are_overdue() {
        let assignment = |due_date| AgentTask {
            category: ItemCategory::Assignment,
            ..task(due_date, None)
        };
        let monday: NaiveDate = "2026-11-23".parse().unwrap();
        let (due, overdue) = due_and_overdue(
            vec![
                assignment("2026-11-20"),
                assignment("2026-11-23"),
                task("2026-11-20", None),
                task("2026-11-20", Some("2026-11-27")),
            ],
            monday,
        );
        let dates = |tasks: &[AgentTask]| -> Vec<(ItemCategory, String)> {
            tasks
                .iter()
                .map(|task| (task.category, task.due_date.to_string()))
                .collect()
        };
        assert_eq!(
            dates(&due),
            [
                (ItemCategory::Assignment, "2026-11-23".to_owned()),
                (ItemCategory::Exam, "2026-11-20".to_owned()),
            ]
        );
        assert_eq!(
            dates(&overdue),
            [(ItemCategory::Assignment, "2026-11-20".to_owned())]
        );
    }
}
