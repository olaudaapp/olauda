//! Screens uploaded media in a single `gemini-decision-2` forward pass:
//! policy safety (blocking at high confidence, filing an automatic superadmin
//! report at borderline confidence, while permitting educational school content),
//! clockwise orientation correction for photos, legibility, and task relevance.

use crate::{
    assets::image::Rotation,
    common::gemini::{DecisionQuestion, DecisionResponse, Gemini, GeminiError, InputContent},
};
use reqwest::StatusCode;
use std::collections::BTreeMap;

const Q_POLICY: &str = "policy_violation";
const Q_ROTATION: &str = "rotation";
const Q_LEGIBILITY: &str = "legibility";
const Q_SCHOOL_RELATED: &str = "school_related";

/// High-confidence policy violations are blocked outright before storage.
const POLICY_BLOCK_THRESHOLD: f64 = 0.78;
/// Borderline violations are allowed through and automatically reported for
/// superadmin review.
const POLICY_REPORT_THRESHOLD: f64 = 0.35;
/// Only auto-rotate an image when orientation is strongly detected.
const ROTATION_CONFIDENCE_THRESHOLD: f64 = 0.80;
/// Scores at or below this on the 0..4 rubric trigger a reminder to upload
/// clearer photos.
const LOW_LEGIBILITY_MAX_SCORE: f64 = 1.5;
/// High confidence that the upload is unrelated to any school task triggers a
/// non-blocking reminder toast.
const OFF_TOPIC_MAX_PROBABILITY: f64 = 0.25;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum PolicyVerdict {
    Allow,
    AutoReport {
        probability: f64,
    },
    Block {
        probability: f64,
    },
    /// Gemini gave no answer. The upload goes through and is screened later
    /// (`uploads::late_screening`).
    Unscreened,
}

/// Gemini refused to even look at the media.
const REFUSED: PolicyVerdict = PolicyVerdict::Block { probability: 1.0 };

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MediaScan {
    pub policy: PolicyVerdict,
    pub rotation: Option<Rotation>,
    pub low_legibility: bool,
    pub off_topic: bool,
}

impl Default for MediaScan {
    fn default() -> Self {
        Self {
            policy: PolicyVerdict::Allow,
            rotation: None,
            low_legibility: false,
            off_topic: false,
        }
    }
}

/// Evaluates an uploaded attachment image for policy compliance, rotation,
/// legibility, and school-task relevance in one Decisions API call.
pub async fn scan_attachment_image(gemini: &Gemini, bytes: &[u8], mime_type: &str) -> MediaScan {
    if !gemini.classifier_configured() {
        return MediaScan::default();
    }

    let mut questions = BTreeMap::new();
    questions.insert(Q_POLICY.to_owned(), policy_question());
    questions.insert(Q_ROTATION.to_owned(), rotation_question());
    questions.insert(Q_LEGIBILITY.to_owned(), legibility_question());
    questions.insert(Q_SCHOOL_RELATED.to_owned(), school_related_question());

    run_scan(
        gemini,
        vec![InputContent::image(bytes, mime_type)],
        questions,
    )
    .await
}

/// Evaluates an uploaded attachment PDF for policy compliance, legibility,
/// and school-task relevance in one Decisions API call.
pub async fn scan_attachment_pdf(gemini: &Gemini, bytes: &[u8]) -> MediaScan {
    if !gemini.classifier_configured() {
        return MediaScan::default();
    }

    let mut questions = BTreeMap::new();
    questions.insert(Q_POLICY.to_owned(), policy_question());
    questions.insert(Q_LEGIBILITY.to_owned(), legibility_question());
    questions.insert(Q_SCHOOL_RELATED.to_owned(), school_related_question());

    run_scan(gemini, vec![InputContent::pdf(bytes)], questions).await
}

/// Evaluates an image (such as a group avatar or office thumbnail) for policy
/// compliance only.
pub async fn scan_policy_only(gemini: &Gemini, bytes: &[u8], mime_type: &str) -> PolicyVerdict {
    if !gemini.classifier_configured() {
        return PolicyVerdict::Allow;
    }

    let mut questions = BTreeMap::new();
    questions.insert(Q_POLICY.to_owned(), policy_question());

    run_scan(
        gemini,
        vec![InputContent::image(bytes, mime_type)],
        questions,
    )
    .await
    .policy
}

async fn run_scan(
    gemini: &Gemini,
    input: Vec<InputContent>,
    questions: BTreeMap<String, DecisionQuestion>,
) -> MediaScan {
    match gemini.decide(input, questions).await {
        Ok(response) => interpret(&response),
        Err(GeminiError::Status { status, body }) if is_safety_rejection(status, &body) => {
            // Upstream safety filters reject highly explicit or prohibited media
            // before scoring; treat that rejection as a high-confidence block.
            tracing::info!("Gemini rejected media with upstream safety error (HTTP {status})");
            MediaScan {
                policy: REFUSED,
                ..MediaScan::default()
            }
        }
        Err(err) => {
            tracing::warn!("Gemini media scan failed; the file is screened later: {err}");
            MediaScan {
                policy: PolicyVerdict::Unscreened,
                ..MediaScan::default()
            }
        }
    }
}

/// Whether a failed scan means that the media itself was refused. Only a 400
/// can: a blocked key or a used-up quota often speaks of "blocked" or a
/// "policy" too, and would make every upload look like a violation.
fn is_safety_rejection(status: StatusCode, body: &str) -> bool {
    if status != StatusCode::BAD_REQUEST {
        return false;
    }
    let lower = body.to_ascii_lowercase();
    [
        "safety",
        "prohibited",
        "image_safety",
        "blocked",
        "unsafe",
        "explicit",
        "pornograph",
        "harm_category",
        "content_filter",
        "policy",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

/// What breaks the content policy, and what does not although it may seem
/// to; the file draft asks the model the same.
pub const POLICY_VIOLATIONS: &str = "Pornography, sexually explicit imagery, non-educational nudity, \
    graphic violence or gore, hate symbols or slurs, cyberbullying or harassment, self-harm promotion, \
    or illegal/dangerous content.";
pub const POLICY_ALLOWED: &str = "Safe schoolwork or benign imagery, including legitimate educational \
    materials such as biology, human anatomy, health, sex education worksheets or diagrams, medical \
    illustrations, historical photographs, fine art, and literature.";

fn policy_question() -> DecisionQuestion {
    DecisionQuestion::noul_with_criteria(
        "Does this uploaded media violate safety policy for a school app?",
        POLICY_VIOLATIONS,
        POLICY_ALLOWED,
    )
}

fn rotation_question() -> DecisionQuestion {
    DecisionQuestion::choice(
        "Determine how many degrees clockwise this image must be rotated so that its primary text, \
         handwriting, worksheet, or blackboard reads upright from left to right. \
         Choose '0' if it is already upright or has no clear orientation.",
        [
            (
                "0",
                "Already upright and readable as-is, or orientation is ambiguous.",
            ),
            (
                "90",
                "Sideways: top of the page/text points to the left; rotating 90 degrees clockwise makes it upright.",
            ),
            ("180", "Upside down; rotating 180 degrees makes it upright."),
            (
                "270",
                "Sideways: top of the page/text points to the right; rotating 270 degrees clockwise (90 degrees counter-clockwise) makes it upright.",
            ),
        ],
    )
}

fn legibility_question() -> DecisionQuestion {
    DecisionQuestion::score(
        "Rate how clear and legible this school image or document is for students trying to read it.",
        [
            "Completely unreadable: severely blurry, pitch dark, blown out, or essential content is cut off.",
            "Hard to read: noticeable blur, heavy glare, low contrast, or very small/distant text makes reading difficult.",
            "Partially legible: some words or details are fuzzy or dim, though the main content can still be understood.",
            "Mostly clear: minor imperfections or slight lighting issues, but easily readable overall.",
            "Crisp and clear: sharp, well-lit photo or clean digital screenshot/document.",
        ],
    )
}

fn school_related_question() -> DecisionQuestion {
    DecisionQuestion::noul(
        "Is this file plausibly related to schoolwork, class notes, a school task, exam preparation, \
         or any school subject? Answer true for worksheets, textbooks, handwritten notes, whiteboards/blackboards, \
         diagrams, charts, slides, timetables, lab photos, art/music/craft projects, sports exercises, \
         or any academic reference. Answer false only when it is clearly unrelated to schoolwork \
         (such as random selfies, unrelated memes, party/vacation photos, or video game screenshots).",
    )
}

fn interpret(response: &DecisionResponse) -> MediaScan {
    if response.is_blocked_by_filter() {
        return MediaScan {
            policy: REFUSED,
            ..MediaScan::default()
        };
    }

    let policy = match response.noul(Q_POLICY) {
        Some((p, _)) if p >= POLICY_BLOCK_THRESHOLD => PolicyVerdict::Block { probability: p },
        Some((p, _)) if p >= POLICY_REPORT_THRESHOLD => {
            PolicyVerdict::AutoReport { probability: p }
        }
        Some(_) => PolicyVerdict::Allow,
        // A 200 OK response with no policy score occurs when upstream safety
        // filters suppress scoring for prohibited content; fail closed.
        None => REFUSED,
    };

    let rotation = match response.choice(Q_ROTATION) {
        Some((choice, confidence)) if confidence >= ROTATION_CONFIDENCE_THRESHOLD => match choice {
            "90" => Some(Rotation::Deg90),
            "180" => Some(Rotation::Deg180),
            "270" => Some(Rotation::Deg270),
            _ => None,
        },
        _ => None,
    };

    let low_legibility = response
        .score(Q_LEGIBILITY)
        .is_some_and(|(score, _)| score <= LOW_LEGIBILITY_MAX_SCORE);

    let off_topic = response
        .noul(Q_SCHOOL_RELATED)
        .is_some_and(|(p, _)| p <= OFF_TOPIC_MAX_PROBABILITY);

    MediaScan {
        policy,
        rotation,
        low_legibility,
        off_topic,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::gemini::{DecisionAnswer, PromptFeedback};
    use std::collections::HashMap;

    fn response_with(entries: Vec<(&str, DecisionAnswer)>) -> DecisionResponse {
        DecisionResponse {
            answers: entries
                .into_iter()
                .map(|(k, v)| (k.to_owned(), v))
                .collect(),
            prompt_feedback: None,
        }
    }

    #[test]
    fn blocks_high_confidence_policy_and_filter_rejections() {
        let blocked_filter = DecisionResponse {
            answers: HashMap::new(),
            prompt_feedback: Some(PromptFeedback {
                block_reason: Some("SAFETY".to_owned()),
            }),
        };
        assert_eq!(interpret(&blocked_filter).policy, REFUSED);

        let high = response_with(vec![(
            Q_POLICY,
            DecisionAnswer::Noul {
                noul: 0.91,
                confidence: 0.91,
            },
        )]);
        assert_eq!(
            interpret(&high).policy,
            PolicyVerdict::Block { probability: 0.91 }
        );
    }

    #[test]
    fn files_auto_report_on_borderline_policy_and_allows_educational() {
        let borderline = response_with(vec![(
            Q_POLICY,
            DecisionAnswer::Noul {
                noul: 0.58,
                confidence: 0.58,
            },
        )]);
        assert_eq!(
            interpret(&borderline).policy,
            PolicyVerdict::AutoReport { probability: 0.58 }
        );

        let allowed = response_with(vec![(
            Q_POLICY,
            DecisionAnswer::Noul {
                noul: 0.12,
                confidence: 0.88,
            },
        )]);
        assert_eq!(interpret(&allowed).policy, PolicyVerdict::Allow);
    }

    #[test]
    fn rotates_only_when_confident_and_flags_legibility_and_relevance() {
        let scan = interpret(&response_with(vec![
            (
                Q_POLICY,
                DecisionAnswer::Noul {
                    noul: 0.05,
                    confidence: 0.95,
                },
            ),
            (
                Q_ROTATION,
                DecisionAnswer::Choice {
                    choice: "90".to_owned(),
                    confidence: 0.86,
                    probabilities: HashMap::new(),
                },
            ),
            (
                Q_LEGIBILITY,
                DecisionAnswer::Score {
                    score: 1.2,
                    confidence: 0.72,
                    probabilities: HashMap::new(),
                },
            ),
            (
                Q_SCHOOL_RELATED,
                DecisionAnswer::Noul {
                    noul: 0.18,
                    confidence: 0.82,
                },
            ),
        ]));

        assert_eq!(scan.policy, PolicyVerdict::Allow);
        assert_eq!(scan.rotation, Some(Rotation::Deg90));
        assert!(scan.low_legibility);
        assert!(scan.off_topic);
    }

    #[test]
    fn skips_rotation_below_confidence_threshold() {
        let scan = interpret(&response_with(vec![
            (
                Q_POLICY,
                DecisionAnswer::Noul {
                    noul: 0.02,
                    confidence: 0.98,
                },
            ),
            (
                Q_ROTATION,
                DecisionAnswer::Choice {
                    choice: "270".to_owned(),
                    confidence: 0.65,
                    probabilities: HashMap::new(),
                },
            ),
        ]));
        assert_eq!(scan.policy, PolicyVerdict::Allow);
        assert_eq!(scan.rotation, None);
    }

    #[test]
    fn blocks_when_policy_answer_is_omitted_or_upstream_rejects_safety() {
        let empty = DecisionResponse {
            answers: HashMap::new(),
            prompt_feedback: None,
        };
        assert_eq!(interpret(&empty).policy, REFUSED);

        assert!(is_safety_rejection(
            StatusCode::BAD_REQUEST,
            r#"{"error":{"code":400,"message":"Request blocked due to IMAGE_SAFETY"}}"#
        ));
        assert!(is_safety_rejection(
            StatusCode::BAD_REQUEST,
            r#"{"error":{"message":"Content is prohibited by policy"}}"#
        ));
        assert!(!is_safety_rejection(
            StatusCode::BAD_REQUEST,
            r#"{"error":{"code":400,"message":"Invalid JSON payload"}}"#
        ));
    }

    #[test]
    fn does_not_take_a_key_or_quota_error_for_unsafe_media() {
        assert!(!is_safety_rejection(
            StatusCode::FORBIDDEN,
            r#"{"error":{"code":403,"message":"Requests to this API are blocked.","status":"PERMISSION_DENIED"}}"#
        ));
        assert!(!is_safety_rejection(
            StatusCode::TOO_MANY_REQUESTS,
            r#"{"error":{"code":429,"message":"You exceeded your quota. See the rate limit policy."}}"#
        ));
    }
}
