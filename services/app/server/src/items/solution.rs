//! Streams a shared solution for a solvable assignment using
//! `gemini-helium`, combining the task text and all readable attachments,
//! at the length the member chose.

use super::solvable::{TaskContext, format_task_text};
use crate::{
    common::gemini::{Gemini, GeminiError, InputContent},
    error::{AppError, AppResult, ErrorCode},
};
use serde::{Deserialize, Serialize};
use tokio::sync::{Semaphore, SemaphorePermit, mpsc};
use utoipa::ToSchema;

pub const MAX_SOLUTION_CHARS: usize = 24_000;

/// A solution holds its task's media (up to the media byte limit, and its
/// encoded copy) until Gemini has received it, so only a few may at once.
/// Background checks have a slot of their own, so a member never waits
/// behind them.
static MEDIA_SLOTS: Semaphore = Semaphore::const_new(2);

/// One of the solutions' slots for loading `ctx`'s media and handing it to
/// Gemini, held until the stream has opened; none when the task has no
/// readable attachment, since then nothing large is held.
pub async fn media_slot(ctx: &TaskContext) -> Option<SemaphorePermit<'static>> {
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

/// Opens a live text-delta stream from `gemini-helium` (with automatic
/// `gemini-3.8-flash` fallback on `503`/`429`) for `ctx`, written at `length`.
pub async fn open_stream(
    gemini: &Gemini,
    ctx: &TaskContext,
    media: Vec<InputContent>,
    length: SolutionLength,
) -> AppResult<mpsc::Receiver<Result<String, GeminiError>>> {
    if !gemini.generation_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let mut input = Vec::with_capacity(media.len() + 1);
    input.push(InputContent::text(format_task_text(ctx, media.len())));
    input.extend(media);

    gemini
        .interact_text_stream(input, Some(&length.system_instruction()), Some("low"))
        .await
        .map_err(|err| {
            tracing::warn!("Gemini assignment solution stream failed to open: {err}");
            match err {
                GeminiError::NotConfigured => AppError::Upstream {
                    code: ErrorCode::GeminiNotConfigured,
                    message: "Gemini API key is not configured.",
                },
                _ => AppError::Upstream {
                    code: ErrorCode::GeminiUnreachable,
                    message: "Couldn't generate a solution right now.",
                },
            }
        })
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
