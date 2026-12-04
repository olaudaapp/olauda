//! Generates a shared solution for a solvable assignment using
//! `gemini-4-hydrogen`, combining the task text and all readable attachments.

use super::solvable::{TaskContext, format_task_text};
use crate::{
    common::gemini::{Gemini, GeminiError, InputContent},
    error::{AppError, AppResult, ErrorCode},
};

const MAX_SOLUTION_CHARS: usize = 24_000;

const SYSTEM_INSTRUCTION: &str = "\
You are a helpful school tutor creating a complete, accurate solution for a student assignment.
- Write the entire response in the same language as the assignment (or the language of the attached worksheet/book page if the prompt is short like 'S. 37 Nr. 8-10').
- Answer every task, sub-question, or exercise requested by the assignment using the provided prompt and attached images/PDFs.
- Show clear, easy-to-follow steps for calculations and structured reasoning for open questions or essays.
- Keep the formatting clean and readable with headings, numbered lists, or short paragraphs as appropriate.
- Do not include meta commentary, disclaimers, or introductory filler like 'Here is your solution:'.";

/// Calls `gemini-4-hydrogen` to produce a complete solution for `ctx`.
pub async fn generate(
    gemini: &Gemini,
    ctx: &TaskContext,
    media: Vec<InputContent>,
) -> AppResult<String> {
    if !gemini.is_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let mut input = Vec::with_capacity(media.len() + 1);
    input.push(InputContent::text(format!(
        "Solve the following school assignment completely:\n\n{}",
        format_task_text(ctx, media.len())
    )));
    input.extend(media);

    let text = gemini
        .interact_text(input, Some(SYSTEM_INSTRUCTION), Some("medium"))
        .await
        .map_err(|err| {
            tracing::warn!("Gemini assignment solution generation failed: {err}");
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
        })?;

    let cleaned: String = text.trim().chars().take(MAX_SOLUTION_CHARS).collect();
    if cleaned.is_empty() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiUnreachable,
            message: "Gemini returned an empty solution.",
        });
    }

    Ok(cleaned)
}
