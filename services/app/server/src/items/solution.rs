//! Streams a shared solution for a solvable assignment using
//! `gemini-4-hydrogen`, combining the task text and all readable attachments.

use super::solvable::{TaskContext, format_task_text};
use crate::{
    common::gemini::{Gemini, GeminiError, InputContent},
    error::{AppError, AppResult, ErrorCode},
};
use tokio::sync::mpsc;

pub const MAX_SOLUTION_CHARS: usize = 24_000;

const SYSTEM_INSTRUCTION: &str = "\
Write the finished answer to a school assignment as a capable student would write it.

Language:
- Write in the language the assignment is written in, EXCEPT when the task explicitly asks for another language OR the school subject clearly requires that language (for example, a German prompt like 'Schreibe eine Seite über deine Ferien' for the subject English must be answered in English; a German prompt for French must be answered in French).

Perspective and effort:
- Do not write as a tutor, teacher, or AI assistant helping someone. Write the raw completed work itself, so it reads identically to a real student's own answer.
- Be 100% factually and mathematically accurate, but keep the effort, depth, and phrasing at a realistic student level—concise, natural, and simple rather than over-explained or academic.
- Keep the answer as short as needed to fulfill the task accurately.
- Output ONLY the raw answer. Never add greetings, preambles, meta commentary, disclaimers, or closing offers (no 'Here is the solution', no 'Let me know if you need more help').
- If the assignment references multiple exercises and only some are visible in the attached files, solve the visible ones accurately without rambling about what is missing.

Formatting:
- Default to plain text. For simple tasks, write a few plain sentences or a few plain bullet points.
- Never use bold (**text**, __text__) or italic (*text*, _text_) formatting anywhere.
- Only use bullet points (- ) or numbered lists (1. ) when the task actually calls for a list or numbered sub-tasks (e.g., naming 5 important years in history, or sub-questions a/b/c). Do not insert bullet points into the middle of a regular essay or prose answer.
- Use headings sparingly only when separating sections genuinely helps, and ONLY use level-3 headings (### Heading). Never use #, ##, ####, or horizontal rules.
- Only use a Markdown pipe table when the task genuinely calls for tabular data.";

/// Opens a live text-delta stream from `gemini-4-hydrogen` (with automatic
/// `gemini-3.8-flash` fallback on `503`/`429`) for `ctx`.
pub async fn open_stream(
    gemini: &Gemini,
    ctx: &TaskContext,
    media: Vec<InputContent>,
) -> AppResult<mpsc::Receiver<Result<String, GeminiError>>> {
    if !gemini.is_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let mut input = Vec::with_capacity(media.len() + 1);
    input.push(InputContent::text(format_task_text(ctx, media.len())));
    input.extend(media);

    gemini
        .interact_text_stream(input, Some(SYSTEM_INSTRUCTION), Some("medium"))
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
