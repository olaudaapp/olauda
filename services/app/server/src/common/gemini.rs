//! Client for Google's Gemini API (`gemini-decision-2` via the Decisions API
//! and `gemini-helium` / `gemini-4-neon` via the Interactions API).
//!
//! The classifier and text generation each have a key of their own:
//! `GEMINI_API_KEY` (free tier) for the classifier, `GEMINI_GENERATION_API_KEY`
//! (paid) for text generation. Without a key, callers check
//! [`Gemini::classifier_configured`] or [`Gemini::generation_configured`] and
//! fall back to local behavior rather than failing core operations.

use base64::{Engine, engine::general_purpose::STANDARD as BASE64};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::Duration,
};

pub const DECISION_MODEL: &str = "gemini-decision-2";
pub const HELIUM_MODEL: &str = "gemini-helium";
pub const NEON_MODEL: &str = "gemini-4-neon";
/// Used only when `gemini-helium` returns persistent 503 high-demand errors.
const HELIUM_FALLBACK_MODEL: &str = "gemini-3.8-flash";

const DEFAULT_BASE_URL: &str = "https://generativelanguage.googleapis.com";
const INTERACTIONS_API_REVISION: &str = "2026-05-20";
const DECISION_TIMEOUT: Duration = Duration::from_secs(20);
const INTERACTION_TIMEOUT: Duration = Duration::from_secs(120);
/// A streamed interaction sends nothing while the model thinks (a thought step
/// only ends with its signature), so a stream is bounded by how long it may go
/// quiet, not by how long the whole answer takes to write.
const STREAM_IDLE_TIMEOUT: Duration = Duration::from_secs(180);
/// Overrides the shared client's short timeout for the stream's whole body;
/// only a stream that keeps sending data runs this long.
const STREAM_MAX_DURATION: Duration = Duration::from_secs(10 * 60);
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
    #[error("Gemini sent nothing for {0:?}")]
    StreamStalled(Duration),
    #[error("Gemini stream failed: {0}")]
    StreamFailed(String),
}

#[derive(Clone)]
pub struct Gemini(Arc<Inner>);

struct Inner {
    http: Client,
    classifier_key: String,
    generation_key: String,
    base_url: String,
}

impl std::fmt::Debug for Gemini {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Gemini")
            .field("classifier_configured", &self.classifier_configured())
            .field("generation_configured", &self.generation_configured())
            .field("base_url", &self.0.base_url)
            .finish()
    }
}

impl Gemini {
    pub fn new(
        http: Client,
        classifier_key: impl Into<String>,
        generation_key: impl Into<String>,
    ) -> Self {
        Self::with_base_url(http, classifier_key, generation_key, DEFAULT_BASE_URL)
    }

    pub fn with_base_url(
        http: Client,
        classifier_key: impl Into<String>,
        generation_key: impl Into<String>,
        base_url: impl Into<String>,
    ) -> Self {
        Self(Arc::new(Inner {
            http,
            classifier_key: classifier_key.into(),
            generation_key: generation_key.into(),
            base_url: base_url.into().trim_end_matches('/').to_owned(),
        }))
    }

    /// Whether [`Gemini::decide`] can run.
    pub fn classifier_configured(&self) -> bool {
        !self.0.classifier_key.is_empty()
    }

    /// Whether text generation ([`Gemini::interact_json`],
    /// [`Gemini::interact_text_stream`]) can run.
    pub fn generation_configured(&self) -> bool {
        !self.0.generation_key.is_empty()
    }

    /// Evaluates one or more closed-set decision questions against a shared
    /// multimodal input in a single forward pass (`POST /v1beta/decisions`).
    pub async fn decide(
        &self,
        input: Vec<InputContent>,
        questions: BTreeMap<String, DecisionQuestion>,
    ) -> Result<DecisionResponse, GeminiError> {
        if !self.classifier_configured() {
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
            .header("x-goog-api-key", &self.0.classifier_key)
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

    /// Runs a stateless interaction (`POST /v1beta/interactions`) with `model`
    /// constrained to a JSON Schema and parses the resulting model output.
    pub async fn interact_json<T: DeserializeOwned>(
        &self,
        model: &'static str,
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
        schema: serde_json::Value,
    ) -> Result<T, GeminiError> {
        let models: &[&'static str] = if model == NEON_MODEL {
            &[NEON_MODEL, HELIUM_MODEL]
        } else {
            &[model, HELIUM_FALLBACK_MODEL]
        };
        let text = self
            .run_interaction(
                models,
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

    /// Runs a stateless `gemini-helium` interaction returning a channel of
    /// incremental text deltas (`POST /v1beta/interactions?alt=sse`, `stream: true`).
    /// Falls back to `gemini-3.8-flash` on persistent `503` or `429` responses.
    pub async fn interact_text_stream(
        &self,
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
    ) -> Result<tokio::sync::mpsc::Receiver<Result<String, GeminiError>>, GeminiError> {
        if !self.generation_configured() {
            return Err(GeminiError::NotConfigured);
        }

        let url = format!("{}/v1beta/interactions?alt=sse", self.0.base_url);

        let mut last_status = StatusCode::SERVICE_UNAVAILABLE;
        let mut last_body = String::new();

        for model in [HELIUM_MODEL, HELIUM_FALLBACK_MODEL] {
            let generation_config =
                thinking_level_for_model(model, thinking_level).map(|level| GenerationConfig {
                    thinking_level: level,
                });
            let payload = CreateInteractionRequest {
                model,
                input: &input,
                system_instruction,
                store: false,
                stream: Some(true),
                generation_config: generation_config.as_ref(),
                response_format: None,
            };

            let max_attempts = if model == HELIUM_MODEL {
                INTERACTION_MAX_ATTEMPTS
            } else {
                2
            };

            for attempt in 1..=max_attempts {
                let request = self
                    .0
                    .http
                    .post(&url)
                    .timeout(STREAM_MAX_DURATION)
                    .header("x-goog-api-key", &self.0.generation_key)
                    .header("Accept", "text/event-stream")
                    .header("Api-Revision", INTERACTIONS_API_REVISION)
                    .json(&payload)
                    .send();
                let response = tokio::time::timeout(INTERACTION_TIMEOUT, request)
                    .await
                    .map_err(|_| GeminiError::StreamStalled(INTERACTION_TIMEOUT))??;

                let status = response.status();
                if status.is_success() {
                    let (tx, rx) = tokio::sync::mpsc::channel(32);
                    tokio::spawn(forward_interaction_sse(response, tx));
                    return Ok(rx);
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
                    if model == HELIUM_MODEL {
                        tracing::warn!(
                            "gemini-helium stream returned {status}; falling back to {HELIUM_FALLBACK_MODEL}"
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

    async fn run_interaction(
        &self,
        models: &[&'static str],
        input: Vec<InputContent>,
        system_instruction: Option<&str>,
        thinking_level: Option<&str>,
        response_format: Option<TextResponseFormat>,
    ) -> Result<String, GeminiError> {
        if !self.generation_configured() {
            return Err(GeminiError::NotConfigured);
        }

        let url = format!("{}/v1beta/interactions", self.0.base_url);

        let mut last_status = StatusCode::SERVICE_UNAVAILABLE;
        let mut last_body = String::new();

        for (index, &model) in models.iter().enumerate() {
            let generation_config =
                thinking_level_for_model(model, thinking_level).map(|level| GenerationConfig {
                    thinking_level: level,
                });
            let payload = CreateInteractionRequest {
                model,
                input: &input,
                system_instruction,
                store: false,
                stream: None,
                generation_config: generation_config.as_ref(),
                response_format: response_format.as_ref(),
            };

            let max_attempts = if index == 0 {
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
                    .header("x-goog-api-key", &self.0.generation_key)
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
                    if let Some(&fallback) = models.get(index + 1) {
                        tracing::warn!("{model} returned {status}; falling back to {fallback}");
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

fn thinking_level_for_model<'a>(model: &str, level: Option<&'a str>) -> Option<&'a str> {
    // gemini-3.8-flash rejects `minimal`; downgrade to its lowest supported level.
    if model == HELIUM_FALLBACK_MODEL && level == Some("minimal") {
        Some("low")
    } else {
        level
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
    stream: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    generation_config: Option<&'a GenerationConfig<'a>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    response_format: Option<&'a TextResponseFormat>,
}

#[derive(Debug, Deserialize)]
struct InteractionStreamEvent {
    #[serde(default)]
    event_type: String,
    #[serde(default)]
    step: Option<InteractionStep>,
    #[serde(default)]
    delta: Option<InteractionContent>,
    #[serde(default)]
    error: Option<InteractionStreamError>,
}

#[derive(Debug, Deserialize)]
struct InteractionStreamError {
    #[serde(default)]
    message: String,
}

/// What one SSE `data:` line of a streamed interaction means for its reader.
#[derive(Debug, PartialEq)]
enum StreamLine {
    Text(String),
    /// The interaction ended with an error instead of completing.
    Failed(String),
    Ignored,
}

fn parse_sse_data(data: &str) -> StreamLine {
    let trimmed = data.trim();
    if trimmed.is_empty() || trimmed == "[DONE]" {
        return StreamLine::Ignored;
    }
    let Ok(event) = serde_json::from_str::<InteractionStreamEvent>(trimmed) else {
        return StreamLine::Ignored;
    };
    let text = match event.event_type.as_str() {
        "step.start" => event
            .step
            .filter(|step| step.kind == "model_output")
            .map(|step| {
                step.content
                    .into_iter()
                    .filter(|c| c.kind == "text")
                    .filter_map(|c| c.text)
                    .collect::<String>()
            }),
        "step.delta" => event
            .delta
            .filter(|delta| delta.kind == "text")
            .and_then(|delta| delta.text),
        "error" => {
            let message = event.error.map(|e| e.message).unwrap_or_default();
            return StreamLine::Failed(message);
        }
        _ => None,
    };
    match text {
        Some(text) if !text.is_empty() => StreamLine::Text(text),
        _ => StreamLine::Ignored,
    }
}

/// Forwards one `data:` line; false once the reader should stop.
async fn forward_sse_line(
    line: &str,
    tx: &tokio::sync::mpsc::Sender<Result<String, GeminiError>>,
) -> bool {
    let Some(data) = line.trim_end_matches('\r').strip_prefix("data:") else {
        return true;
    };
    match parse_sse_data(data) {
        StreamLine::Text(text) => tx.send(Ok(text)).await.is_ok(),
        StreamLine::Failed(message) => {
            let _ = tx.send(Err(GeminiError::StreamFailed(message))).await;
            false
        }
        StreamLine::Ignored => true,
    }
}

async fn forward_interaction_sse(
    mut response: reqwest::Response,
    tx: tokio::sync::mpsc::Sender<Result<String, GeminiError>>,
) {
    let mut buffer = String::new();
    let mut raw_pending = Vec::new();

    loop {
        let chunk = match tokio::time::timeout(STREAM_IDLE_TIMEOUT, response.chunk()).await {
            Ok(chunk) => chunk,
            Err(_) => {
                let _ = tx
                    .send(Err(GeminiError::StreamStalled(STREAM_IDLE_TIMEOUT)))
                    .await;
                return;
            }
        };
        match chunk {
            Ok(Some(bytes)) => {
                raw_pending.extend_from_slice(&bytes);
                let valid_len = match std::str::from_utf8(&raw_pending) {
                    Ok(s) => {
                        buffer.push_str(s);
                        raw_pending.len()
                    }
                    Err(e) => {
                        let up_to = e.valid_up_to();
                        if up_to > 0
                            && let Ok(s) = std::str::from_utf8(&raw_pending[..up_to])
                        {
                            buffer.push_str(s);
                        }
                        up_to
                    }
                };
                raw_pending.drain(..valid_len);

                while let Some(newline) = buffer.find('\n') {
                    let line = buffer[..newline].to_owned();
                    buffer.drain(..=newline);
                    if !forward_sse_line(&line, &tx).await {
                        return;
                    }
                }
            }
            Ok(None) => {
                forward_sse_line(&buffer, &tx).await;
                return;
            }
            Err(err) => {
                let _ = tx.send(Err(GeminiError::Http(err))).await;
                return;
            }
        }
    }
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

    #[test]
    fn extracts_text_from_interaction_sse_events() {
        let start = r#"{"index":1,"step":{"type":"model_output","content":[{"type":"text","text":"Once "}]},"event_type":"step.start"}"#;
        let delta =
            r#"{"index":1,"delta":{"type":"text","text":"upon a time"},"event_type":"step.delta"}"#;
        let thought_start = r#"{"index":0,"step":{"type":"thought"},"event_type":"step.start"}"#;
        let thought = r#"{"index":0,"delta":{"type":"thought_signature","signature":"abc"},"event_type":"step.delta"}"#;
        let done = r#"{"interaction":{"status":"completed"},"event_type":"interaction.completed"}"#;

        assert_eq!(parse_sse_data(start), StreamLine::Text("Once ".to_owned()));
        assert_eq!(
            parse_sse_data(delta),
            StreamLine::Text("upon a time".to_owned())
        );
        assert_eq!(parse_sse_data(thought_start), StreamLine::Ignored);
        assert_eq!(parse_sse_data(thought), StreamLine::Ignored);
        assert_eq!(parse_sse_data(done), StreamLine::Ignored);
        assert_eq!(parse_sse_data(" [DONE]"), StreamLine::Ignored);
    }

    #[test]
    fn reports_an_error_event_instead_of_ending_quietly() {
        let error = r#"{"error":{"message":"The model is overloaded.","code":"unavailable"},"event_type":"error"}"#;
        assert_eq!(
            parse_sse_data(error),
            StreamLine::Failed("The model is overloaded.".to_owned())
        );
    }

    #[test]
    fn downgrades_minimal_thinking_for_helium_fallback_model() {
        assert_eq!(
            thinking_level_for_model(HELIUM_MODEL, Some("minimal")),
            Some("minimal")
        );
        assert_eq!(
            thinking_level_for_model(HELIUM_FALLBACK_MODEL, Some("minimal")),
            Some("low")
        );
        assert_eq!(
            thinking_level_for_model(HELIUM_FALLBACK_MODEL, Some("low")),
            Some("low")
        );
        assert_eq!(thinking_level_for_model(HELIUM_FALLBACK_MODEL, None), None);
    }
}
