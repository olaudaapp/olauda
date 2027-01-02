//! Streams a shared solution for a solvable assignment using
//! `gemini-helium`, combining the task text and all readable attachments,
//! at the length the member chose.

use super::{
    dto::SolutionStreamEvent,
    solvable::{TaskContext, format_task_text, load_media_blocks, load_task_context},
};
use crate::{
    activity_log::record_activity,
    common::{
        cloudinary::Cloudinary,
        gemini::{Gemini, GeminiError, InputContent},
    },
    error::{AppError, AppResult, ErrorCode},
    realtime::event::{Notice, publish},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use std::time::Duration;
use tokio::{
    sync::{Semaphore, SemaphorePermit, mpsc},
    time::Instant,
};
use utoipa::ToSchema;
use uuid::Uuid;

const MAX_SOLUTION_CHARS: usize = 24_000;
const UNAVAILABLE: &str = "Couldn't generate a solution right now.";

/// A solution holds its task's media (up to the media byte limit, and its
/// encoded copy) until Gemini has received it, so only a few may at once.
/// Background checks have a slot of their own, so a member never waits
/// behind them.
static MEDIA_SLOTS: Semaphore = Semaphore::const_new(2);

/// One of the solutions' slots for loading `ctx`'s media and handing it to
/// Gemini, held until the stream has opened; none when the task has no
/// readable attachment, since then nothing large is held.
async fn media_slot(ctx: &TaskContext) -> Option<SemaphorePermit<'static>> {
    if !ctx.has_readable_media() {
        return None;
    }
    // The semaphore is never closed, so the slot is always granted.
    MEDIA_SLOTS.acquire().await.ok()
}

/// How long a member wants generated solutions to be. An assignment keeps one
/// shared solution per length; the names are stored in the member's
/// preferences and in `item_solutions.length`, so they must not change.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, sqlx::Type, ToSchema,
)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum SolutionLength {
    /// The least that still answers every part of the task.
    Brief,
    /// What a capable student would hand in.
    #[default]
    Standard,
    /// A model solution, as an A+ student would write it.
    Thorough,
}

impl SolutionLength {
    /// How much to write, the only part of the instruction the length changes.
    const fn effort_rules(self) -> &'static str {
        match self {
            Self::Brief => BRIEF_EFFORT,
            Self::Standard => STANDARD_EFFORT,
            Self::Thorough => THOROUGH_EFFORT,
        }
    }

    fn system_instruction(self) -> String {
        format!(
            "{INTRO}\n\n{LANGUAGE_RULES}\n\n{PERSPECTIVE_RULES}\n{}\n\n{FORMATTING_RULES}",
            self.effort_rules()
        )
    }
}

const INTRO: &str =
    "Write the finished answer to a school assignment as a student would hand it in.";

const LANGUAGE_RULES: &str = "\
Language:
- Write in the language the assignment is written in, EXCEPT when the task explicitly asks for another language OR the school subject clearly requires that language (for example, a German prompt like 'Schreibe eine Seite über deine Ferien' for the subject English must be answered in English; a German prompt for French must be answered in French).";

const PERSPECTIVE_RULES: &str = "\
Perspective:
- Do not write as a tutor, teacher, or AI assistant helping someone. Write the raw completed work itself, so it reads identically to a real student's own answer.
- Be 100% factually and mathematically accurate at every length.
- Output ONLY the raw answer. Never add greetings, preambles, meta commentary, disclaimers, or closing offers (no 'Here is the solution', no 'Let me know if you need more help').
- If the assignment asks for several exercises and the files show only some of them, solve those and name each missing one in a single short line in its place, so that nobody takes the answer for complete.";

// Ten minutes before the deadline: every requirement met, nothing beyond it.
const BRIEF_EFFORT: &str = "\
Length and effort (brief):
- Write the shortest possible answer that still fulfills every explicit requirement of the task, like a student finishing it ten minutes before the deadline who does the bare minimum. Brevity matters more than polish: the answer may feel barely sufficient, as long as nothing asked for is missing.
- Answer every part, but each in as few words as possible: a single word, number, or short phrase where that answers it, one sentence where one sentence works. Simple, plain wording.
- No introductions, context, examples, explanations, or justifications unless the task explicitly demands them, and then only the minimum.
- If the task states a minimum length or number of points, meet it exactly and no more.
- For calculations, show only the steps the task requires, then the result.";

// What a reasonable student hands in, which is shorter than a typical AI answer.
const STANDARD_EFFORT: &str = "\
Length and effort (standard):
- Write what a capable, reasonable student would hand in: complete and correct, with the effort, depth, and phrasing at a realistic student level—concise, natural, and simple rather than over-explained or academic.
- Keep it clearly shorter than a typical AI-written answer: as short as needed to fulfill the task accurately, with a brief reason or step where the task expects one, and no padding.";

// A model solution: exemplary, but more than most students would write.
const THOROUGH_EFFORT: &str = "\
Length and effort (thorough):
- Write a model solution, as the best student in the class would hand in for an A+: complete, precise, and well-structured, covering every part of the task in depth.
- Explain the reasoning, justify claims with concrete evidence or examples, use the subject's terminology correctly, and show every step of calculations. Essays and longer texts get a clear introduction, a developed main part, and a conclusion.
- Stay at the level of an exceptional student, not a textbook or a teacher: depth comes from substance, never from filler or repetition.
- If the task states a length limit, respect it.";

const FORMATTING_RULES: &str = "\
Formatting:
- Default to plain text. For simple tasks, write a few plain sentences or a few plain bullet points.
- Write formulas the way one types them, with the real characters: x², x₁, √(2x), ½, ·, ≤, →, π, H₂O. One step per line. Never use LaTeX or dollar signs, which would be shown as they are.
- Keep the numbers the assignment gives its exercises, such as Nr. 4 or b).
- Put program code, and nothing else, into a fenced code block (```).
- Never use bold (**text**, __text__) or italic (*text*, _text_) formatting anywhere.
- Only use bullet points (- ) or numbered lists (1. ) when the task actually calls for a list or numbered sub-tasks (e.g., naming 5 important years in history, or sub-questions a/b/c). Do not insert bullet points into the middle of a regular essay or prose answer.
- Use headings sparingly only when separating sections genuinely helps, and ONLY use level-3 headings (### Heading). Never use #, ##, ####, or horizontal rules.
- Only use a Markdown pipe table when the task genuinely calls for tabular data.";

/// The solution one member asked for: an assignment at their chosen length.
#[derive(Debug, Clone, Copy)]
pub struct SolutionTarget {
    pub tenant_id: Uuid,
    pub item_id: Uuid,
    pub user_id: Uuid,
    pub length: SolutionLength,
}

/// Generates the solution in the background and saves it for the group, also
/// once whoever asked for it is gone. The last event is what came of it.
pub fn generate(
    db: PgPool,
    cloudinary: Cloudinary,
    gemini: Gemini,
    target: SolutionTarget,
) -> mpsc::Receiver<SolutionStreamEvent> {
    let (tx, rx) = mpsc::channel(32);
    tokio::spawn(async move {
        let written = write_solution(&db, &cloudinary, &gemini, target, &tx).await;
        let _ = tx
            .send(match written {
                Ok(solution) => SolutionStreamEvent::Done { solution },
                Err(err) => failed(&err),
            })
            .await;
    });
    rx
}

fn failed(err: &AppError) -> SolutionStreamEvent {
    let code = match err {
        AppError::Upstream { code, .. } => Some(*code),
        AppError::Database(err) => {
            tracing::error!("Database error while generating a solution: {err}");
            None
        }
        _ => None,
    };
    SolutionStreamEvent::Error {
        code,
        message: err.to_string(),
    }
}

const fn unreachable(message: &'static str) -> AppError {
    AppError::Upstream {
        code: ErrorCode::GeminiUnreachable,
        message,
    }
}

async fn write_solution(
    db: &PgPool,
    cloudinary: &Cloudinary,
    gemini: &Gemini,
    target: SolutionTarget,
    tx: &mpsc::Sender<SolutionStreamEvent>,
) -> AppResult<String> {
    let started = Instant::now();
    let task = load_task_context(&mut *db.acquire().await?, target.tenant_id, target.item_id)
        .await?
        .ok_or_else(|| AppError::not_found("Item not found."))?;

    let mut timing = SolutionTiming::default();
    let deltas = {
        // The attachments are no longer held once the stream has opened.
        let _slot = media_slot(&task).await;
        timing.slot_granted = started.elapsed();
        let media = load_media_blocks(cloudinary, &task.attachments).await;
        timing.media_loaded = started.elapsed();
        timing.media_files = media.len();
        let deltas = open_stream(gemini, &task, media, target.length).await?;
        timing.stream_opened = started.elapsed();
        deltas
    };

    let on_first_delta = || timing.log_first_delta(target.item_id, started.elapsed());
    let text = forward_deltas(deltas, tx, on_first_delta).await?;
    save(db, target, &task, text.trim()).await
}

/// When each step before a solution's first word finished, counted from the
/// start of its generation, to see what the member waits for.
#[derive(Default)]
struct SolutionTiming {
    slot_granted: Duration,
    media_loaded: Duration,
    stream_opened: Duration,
    media_files: usize,
}

impl SolutionTiming {
    fn log_first_delta(&self, item_id: Uuid, first_delta: Duration) {
        tracing::info!(
            %item_id,
            media_files = self.media_files,
            slot_granted_ms = self.slot_granted.as_millis(),
            media_loaded_ms = self.media_loaded.as_millis(),
            stream_opened_ms = self.stream_opened.as_millis(),
            first_delta_ms = first_delta.as_millis(),
            "Solution reached its first word"
        );
    }
}

/// Opens a live text-delta stream from `gemini-helium` (with automatic
/// `gemini-3.8-flash` fallback on `503`/`429`) for `task`, written at `length`.
async fn open_stream(
    gemini: &Gemini,
    task: &TaskContext,
    media: Vec<InputContent>,
    length: SolutionLength,
) -> AppResult<mpsc::Receiver<Result<String, GeminiError>>> {
    let mut input = Vec::with_capacity(media.len() + 1);
    input.push(InputContent::text(format_task_text(task, media.len())));
    input.extend(media);

    gemini
        .interact_text_stream(input, &length.system_instruction(), "low")
        .await
        .map_err(|err| {
            tracing::warn!("Gemini assignment solution stream failed to open: {err}");
            err.into_app_error(UNAVAILABLE)
        })
}

/// Passes the text on as it arrives, up to the longest solution there can be,
/// and gives all of it.
async fn forward_deltas(
    mut deltas: mpsc::Receiver<Result<String, GeminiError>>,
    tx: &mpsc::Sender<SolutionStreamEvent>,
    on_first_delta: impl Fn(),
) -> AppResult<String> {
    let mut solution = String::new();
    let mut remaining = MAX_SOLUTION_CHARS;

    while let Some(delta) = deltas.recv().await {
        let delta = delta.map_err(|err| {
            tracing::warn!("Gemini solution stream interrupted: {err}");
            unreachable(UNAVAILABLE)
        })?;
        let text: String = delta.chars().take(remaining).collect();
        if text.is_empty() {
            continue;
        }
        if solution.is_empty() {
            on_first_delta();
        }
        remaining -= text.chars().count();
        solution.push_str(&text);
        // Fails once the requester has left; the solution is still finished
        // for the group.
        let _ = tx.send(SolutionStreamEvent::Delta { text }).await;
    }

    if solution.trim().is_empty() {
        return Err(unreachable("Gemini returned an empty solution."));
    }
    Ok(solution)
}

/// Drops what was written for the tasks, which a change to what Gemini reads
/// of them has outdated. Belongs in the transaction of every such change.
pub async fn discard(conn: &mut PgConnection, item_ids: &[Uuid]) -> sqlx::Result<()> {
    // A solution being saved holds this lock. Only a statement of its own
    // finds what was saved while this one waited.
    sqlx::query!(
        r#"SELECT id FROM items WHERE id = ANY($1) ORDER BY id FOR UPDATE"#,
        item_ids
    )
    .fetch_all(&mut *conn)
    .await?;
    sqlx::query!(
        r#"DELETE FROM item_solutions WHERE item_id = ANY($1)"#,
        item_ids
    )
    .execute(conn)
    .await?;

    Ok(())
}

/// [`discard`] for the tasks a file is attached to, before the file is removed
/// from them or becomes readable.
pub async fn discard_with_file(conn: &mut PgConnection, asset_id: Uuid) -> sqlx::Result<()> {
    let item_ids = sqlx::query_scalar!(
        r#"SELECT item_id FROM item_attachments WHERE asset_id = $1"#,
        asset_id
    )
    .fetch_all(&mut *conn)
    .await?;

    discard(conn, &item_ids).await
}

/// Saves the solution and gives the one the group keeps: another member may
/// have finished the same length first, and then everybody keeps theirs. One
/// written for a task that has changed since is not saved.
async fn save(
    db: &PgPool,
    target: SolutionTarget,
    task: &TaskContext,
    solution: &str,
) -> AppResult<String> {
    let mut tx = db.begin().await?;

    // Whoever changes the task locks it too: their change either shows here
    // already or discards what is saved here.
    sqlx::query!(
        r#"SELECT id FROM items WHERE id = $1 FOR SHARE"#,
        target.item_id
    )
    .fetch_optional(&mut *tx)
    .await?;
    let now = load_task_context(&mut tx, target.tenant_id, target.item_id).await?;
    let is_current = now.as_ref().is_some_and(|now| now.reads_like(task));

    let stored = sqlx::query_scalar!(
        r#"WITH inserted AS (
               INSERT INTO item_solutions (item_id, length, solution)
               SELECT id, $3, $4 FROM items
               WHERE id = $1 AND tenant_id = $2 AND category = 'assignment' AND $5
               ON CONFLICT (item_id, length) DO NOTHING
               RETURNING solution
           )
           SELECT solution AS "solution!" FROM inserted
           UNION ALL
           SELECT sol.solution FROM item_solutions sol
           JOIN items i ON i.id = sol.item_id
           WHERE sol.item_id = $1 AND i.tenant_id = $2 AND sol.length = $3
           LIMIT 1"#,
        target.item_id,
        target.tenant_id,
        target.length as SolutionLength,
        solution,
        is_current
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::not_found("The task changed or was deleted meanwhile."))?;

    record_activity(
        &mut *tx,
        target.user_id,
        "item:solution:generate",
        json!({ "itemId": target.item_id, "length": target.length }),
    )
    .await?;
    let visible_to = now.and_then(|now| now.visible_to);
    publish(&mut *tx, [Notice::task(target.tenant_id, visible_to)]).await?;
    tx.commit().await?;

    Ok(stored)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_length_names_match_the_database_check() {
        for (length, stored) in [
            (SolutionLength::Brief, "brief"),
            (SolutionLength::Standard, "standard"),
            (SolutionLength::Thorough, "thorough"),
        ] {
            assert_eq!(serde_json::to_value(length).unwrap(), stored);
        }
    }

    #[test]
    fn each_length_keeps_the_shared_rules_and_asks_for_its_own_effort() {
        let lengths = [
            SolutionLength::Brief,
            SolutionLength::Standard,
            SolutionLength::Thorough,
        ];
        for length in lengths {
            let instruction = length.system_instruction();
            for shared in [LANGUAGE_RULES, PERSPECTIVE_RULES, FORMATTING_RULES] {
                assert!(instruction.contains(shared));
            }
            for other in lengths.into_iter().filter(|other| *other != length) {
                assert!(!instruction.contains(other.effort_rules()));
            }
            assert!(instruction.contains(length.effort_rules()));
        }
    }
}
