//! Client for Google's Gemini API (`gemini-decision-1` via the Decisions API
//! and `gemini-4-hydrogen` via the Interactions API).
//!
//! When `GEMINI_API_KEY` is unset, callers check [`Gemini::is_configured`] and
//! fall back to local behavior rather than failing core operations.

use base64::{Engine, engine::general_purpose::STANDARD as BASE64};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::Duration,
};

pub const DECISION_MODEL: &str = "gemini-decision-1";
pub const HYDROGEN_MODEL: &str = "gemini-4-hydrogen";
/// Used only when `gemini-4-hydrogen` returns persistent 503 high-demand errors.
const HYDROGEN_FALLBACK_MODEL: &str = "gemini-3.8-flash";

const DEFAULT_BASE_URL: &str = "https://generativelanguage.googleapis.com";
const INTERACTIONS_API_REVISION: &str = "2026-05-20";
const DECISION_TIMEOUT: Duration = Duration::from_secs(20);
const INTERACTION_TIMEOUT: Duration = Duration::from_secs(90);
const INTERACTION_MAX_ATTEMPTS: usize = 3;
const INTERACTION_RETRY_DELAY: Duration = Duration::from_millis(1200);

#[derive(Debug, thiserror::Error)]
pub enum GeminiError {
    #[error("Gemini API key is not configured")]
    NotConfigured,
    #[error(transparent)]
    Http(#[from] reqwest::Error),
    #[error("Gemini API answered {status}: {body}")]
    Status { status: StatusCode, body: String },
    #[error("Gemini returned no structured output")]
    EmptyOutput,
    #[error("Gemini returned unreadable structured output: {0}")]
    InvalidOutput(#[from] serde_json::Error),
}

#[derive(Clone)]
pub struct Gemini(Arc<Inner>);

struct Inner {
    http: Client,
    api_key: String,
    base_url: String,
}

impl std::fmt::Debug for Gemini {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Gemini")
            .field("configured", &!self.0.api_key.is_empty())
            .field("base_url", &self.0.base_url)
            .finish()
    }
}

impl Gemini {
    pub fn new(http: Client, api_key: impl Into<String>) -> Self {
        Self::with_base_url(http, api_key, DEFAULT_BASE_URL)
    }

    pub fn with_base_url(
        http: Client,
        api_key: impl Into<String>,
        base_url: impl Into<String>,
    ) -> Self {
        Self(Arc::new(Inner {
            http,
            api_key: api_key.into(),
            base_url: base_url.into().trim_end_matches('/').to_owned(),
        }))
    }

    pub fn is_configured(&self) -> bool {
        !self.0.api_key.is_empty()
    }

    /// Evaluates one or more closed-set decision questions against a shared
    /// multimodal input in a single forward pass (`POST /v1beta/decisions`).
    pub async fn decide(
        &self,
        input: Vec<InputContent>,
        questions: BTreeMap<String, DecisionQuestion>,
    ) -> Result<DecisionResponse, GeminiError> {
        if !self.is_configured() {
            return Err(GeminiError::NotConfigured);
        }

        let payload = CreateDecisionRequest {
            model: DECISION_MODEL,
            input,
            questions,
        };

        let response = self
            .0
            .http
            .post(format!("{}/v1beta/decisions", self.0.base_url))
            .timeout(DECISION_TIMEOUT)
            .header("x-goog-api-key", &self.0.api_key)
            .json(&payload)
            .send()
            .await?;

        let status = response.status();
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            return Err(GeminiError::Status { status, body });
        }

        Ok(response.json().await?)
    }

    /// Runs a stateless `gemini-4-hydrogen` interaction (`POST /v1beta/interactions`)
    /// constrained to a JSON Schema and parses the resulting model output.
    pub async fn interact_json<T: DeserializeOwned>(
        &self,
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
        schema: serde_json::Value,
    ) -> Result<T, GeminiError> {
        let text = self
            .run_interaction(
                input,
                system_instruction,
                thinking_level,
                Some(TextResponseFormat {
                    kind: "text",
                    mime_type: "application/json",
                    schema,
                }),
            )
            .await?;
        Ok(serde_json::from_str(&text)?)
    }

    /// Runs a stateless `gemini-4-hydrogen` interaction returning plain text /
    /// Markdown output.
    pub async fn interact_text(
        &self,
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
    ) -> Result<String, GeminiError> {
        self.run_interaction(input, system_instruction, thinking_level, None)
            .await
    }

    async fn run_interaction(
        &self,
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
        response_format: Option<TextResponseFormat>,
    ) -> Result<String, GeminiError> {
        if !self.is_configured() {
            return Err(GeminiError::NotConfigured);
        }

        let url = format!("{}/v1beta/interactions", self.0.base_url);
        let generation_config = thinking_level.map(|level| GenerationConfig {
            thinking_level: level,
        });

        let mut last_status = StatusCode::SERVICE_UNAVAILABLE;
        let mut last_body = String::new();

        for model in [HYDROGEN_MODEL, HYDROGEN_FALLBACK_MODEL] {
            let payload = CreateInteractionRequest {
                model,
                input: &input,
                system_instruction,
                store: false,
                generation_config: generation_config.as_ref(),
                response_format: response_format.as_ref(),
            };

            let max_attempts = if model == HYDROGEN_MODEL {
                INTERACTION_MAX_ATTEMPTS
            } else {
                2
            };

            for attempt in 1..=max_attempts {
                let response = self
                    .0
                    .http
                    .post(&url)
                    .timeout(INTERACTION_TIMEOUT)
                    .header("x-goog-api-key", &self.0.api_key)
                    .header("Api-Revision", INTERACTIONS_API_REVISION)
                    .json(&payload)
                    .send()
                    .await?;

                let status = response.status();
                if status.is_success() {
                    let interaction: InteractionResponse = response.json().await?;
                    return interaction.output_text().ok_or(GeminiError::EmptyOutput);
                }

                let body = response.text().await.unwrap_or_default();
                if status == StatusCode::SERVICE_UNAVAILABLE
                    || status == StatusCode::TOO_MANY_REQUESTS
                {
                    last_status = status;
                    last_body = body;
                    if status == StatusCode::SERVICE_UNAVAILABLE && attempt < max_attempts {
                        tokio::time::sleep(INTERACTION_RETRY_DELAY * attempt as u32).await;
                        continue;
                    }
                    if model == HYDROGEN_MODEL {
                        tracing::warn!(
                            "gemini-4-hydrogen returned {status}; falling back to {HYDROGEN_FALLBACK_MODEL}"
                        );
                    }
                    break;
                }

                return Err(GeminiError::Status { status, body });
            }
        }

        Err(GeminiError::Status {
            status: last_status,
            body: last_body,
        })
    }
}

/// Shared multimodal content block accepted by both the Decisions API and the
/// Interactions API.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum InputContent {
    Text { text: String },
    Image { data: String, mime_type: String },
    Document { data: String, mime_type: String },
}

impl InputContent {
    pub fn text(text: impl Into<String>) -> Self {
        Self::Text { text: text.into() }
    }

    pub fn image(bytes: &[u8], mime_type: impl Into<String>) -> Self {
        Self::Image {
            data: BASE64.encode(bytes),
            mime_type: mime_type.into(),
        }
    }

    pub fn pdf(bytes: &[u8]) -> Self {
        Self::Document {
            data: BASE64.encode(bytes),
            mime_type: "application/pdf".to_owned(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct NoulCriteria {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub true_description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub false_description: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DecisionQuestion {
    Noul {
        instructions: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        criteria: Option<NoulCriteria>,
    },
    Choice {
        instructions: String,
        criteria: BTreeMap<String, String>,
    },
    Score {
        instructions: String,
        criteria: Vec<String>,
    },
}

impl DecisionQuestion {
    pub fn noul(instructions: impl Into<String>) -> Self {
        Self::Noul {
            instructions: instructions.into(),
            criteria: None,
        }
    }

    pub fn noul_with_criteria(
        instructions: impl Into<String>,
        true_description: impl Into<String>,
        false_description: impl Into<String>,
    ) -> Self {
        Self::Noul {
            instructions: instructions.into(),
            criteria: Some(NoulCriteria {
                true_description: Some(true_description.into()),
                false_description: Some(false_description.into()),
            }),
        }
    }

    pub fn choice(
        instructions: impl Into<String>,
        criteria: impl IntoIterator<Item = (impl Into<String>, impl Into<String>)>,
    ) -> Self {
        Self::Choice {
            instructions: instructions.into(),
            criteria: criteria
                .into_iter()
                .map(|(k, v)| (k.into(), v.into()))
                .collect(),
        }
    }

    pub fn score(
        instructions: impl Into<String>,
        criteria: impl IntoIterator<Item = impl Into<String>>,
    ) -> Self {
        Self::Score {
            instructions: instructions.into(),
            criteria: criteria.into_iter().map(Into::into).collect(),
        }
    }
}

#[derive(Serialize)]
struct CreateDecisionRequest {
    model: &'static str,
    input: Vec<InputContent>,
    questions: BTreeMap<String, DecisionQuestion>,
}

#[derive(Debug, Default, Deserialize)]
pub struct DecisionResponse {
    #[serde(default)]
    pub answers: HashMap<String, DecisionAnswer>,
    #[serde(default, alias = "promptFeedback")]
    pub prompt_feedback: Option<PromptFeedback>,
}

impl DecisionResponse {
    pub fn is_blocked_by_filter(&self) -> bool {
        self.prompt_feedback
            .as_ref()
            .and_then(|f| f.block_reason.as_deref())
            .is_some_and(|reason| !reason.is_empty())
    }

    pub fn noul(&self, id: &str) -> Option<(f64, f64)> {
        match self.answers.get(id) {
            Some(DecisionAnswer::Noul { noul, confidence }) => Some((*noul, *confidence)),
            _ => None,
        }
    }

    pub fn choice(&self, id: &str) -> Option<(&str, f64)> {
        match self.answers.get(id) {
            Some(DecisionAnswer::Choice {
                choice, confidence, ..
            }) => Some((choice.as_str(), *confidence)),
            _ => None,
        }
    }

    pub fn score(&self, id: &str) -> Option<(f64, f64)> {
        match self.answers.get(id) {
            Some(DecisionAnswer::Score {
                score, confidence, ..
            }) => Some((*score, *confidence)),
            _ => None,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct PromptFeedback {
    #[serde(default, alias = "blockReason")]
    pub block_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DecisionAnswer {
    Noul {
        noul: f64,
        confidence: f64,
    },
    Choice {
        choice: String,
        confidence: f64,
        #[serde(default)]
        #[expect(dead_code, reason = "deserialized from the Decisions API schema")]
        probabilities: HashMap<String, f64>,
    },
    Score {
        score: f64,
        confidence: f64,
        #[serde(default)]
        #[expect(dead_code, reason = "deserialized from the Decisions API schema")]
        probabilities: HashMap<String, f64>,
    },
}

#[derive(Serialize)]
struct GenerationConfig<'a> {
    thinking_level: &'a str,
}

#[derive(Serialize)]
struct CreateInteractionRequest<'a> {
    model: &'static str,
    input: &'a [InputContent],
    #[serde(skip_serializing_if = "Option::is_none")]
    system_instruction: Option<&'a str>,
    store: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    generation_config: Option<&'a GenerationConfig<'a>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    response_format: Option<&'a TextResponseFormat>,
}

#[derive(Serialize)]
struct TextResponseFormat {
    #[serde(rename = "type")]
    kind: &'static str,
    mime_type: &'static str,
    schema: serde_json::Value,
}

#[derive(Debug, Deserialize)]
struct InteractionResponse {
    #[serde(default)]
    steps: Vec<InteractionStep>,
}

#[derive(Debug, Deserialize)]
struct InteractionStep {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    content: Vec<InteractionContent>,
}

#[derive(Debug, Deserialize)]
struct InteractionContent {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    text: Option<String>,
}

impl InteractionResponse {
    /// Mirrors the SDK's `output_text`: concatenates text parts of the final
    /// `model_output` step(s).
    fn output_text(&self) -> Option<String> {
        let mut collected = Vec::new();
        for step in self.steps.iter().rev() {
            if step.kind == "model_output" {
                let mut step_text = String::new();
                for part in &step.content {
                    if part.kind == "text"
                        && let Some(text) = &part.text
                    {
                        step_text.push_str(text);
                    }
                }
                if !step_text.is_empty() {
                    collected.push(step_text);
                }
            } else if !collected.is_empty() {
                break;
            }
        }

        if collected.is_empty() {
            return None;
        }
        collected.reverse();
        Some(collected.concat())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_decision_answers_and_prompt_feedback() {
        let raw = r#"{
            "answers": {
                "policy": { "type": "noul", "noul": 0.92, "confidence": 0.92 },
                "rotation": {
                    "type": "choice",
                    "choice": "90",
                    "confidence": 0.88,
                    "probabilities": { "0": 0.05, "90": 0.88, "180": 0.03, "270": 0.04 }
                },
                "legibility": {
                    "type": "score",
                    "score": 1.25,
                    "confidence": 0.70,
                    "probabilities": { "0": 0.15, "1": 0.55, "2": 0.20, "3": 0.10, "4": 0.0 }
                }
            }
        }"#;

        let parsed: DecisionResponse = serde_json::from_str(raw).unwrap();
        assert!(!parsed.is_blocked_by_filter());
        assert_eq!(parsed.noul("policy"), Some((0.92, 0.92)));
        assert_eq!(parsed.choice("rotation"), Some(("90", 0.88)));
        assert_eq!(parsed.score("legibility"), Some((1.25, 0.70)));
    }

    #[test]
    fn detects_blocked_prompt_feedback() {
        let raw = r#"{
            "answers": {},
            "prompt_feedback": { "block_reason": "SAFETY" }
        }"#;
        let parsed: DecisionResponse = serde_json::from_str(raw).unwrap();
        assert!(parsed.is_blocked_by_filter());
    }

    #[test]
    fn extracts_trailing_model_output_text_from_interaction_steps() {
        let raw = r#"{
            "steps": [
                { "type": "user_input", "content": [{ "type": "text", "text": "prompt" }] },
                { "type": "thought", "content": [{ "type": "thought", "text": "thinking" }] },
                { "type": "model_output", "content": [{ "type": "text", "text": "{\"lessons\":[]}" }] }
            ]
        }"#;
        let parsed: InteractionResponse = serde_json::from_str(raw).unwrap();
        assert_eq!(parsed.output_text().as_deref(), Some("{\"lessons\":[]}"));
    }
}
