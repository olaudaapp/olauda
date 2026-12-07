//! Extracts weekly timetable lessons from an uploaded image using
//! `gemini-4-hydrogen` with structured JSON output, matching against the
//! group's existing subjects and courses.

use super::dto::{ImportedLessonDto, ImportedScheduleDto, SubjectDto};
use crate::{
    assets::image::NormalizedImage,
    common::{
        gemini::{Gemini, GeminiError, InputContent},
        group_type::GroupType,
    },
    error::{AppError, AppResult, ErrorCode},
};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

const MAX_IMPORTED_LESSONS: usize = 250;
const MAX_SLOT: i32 = 15;
const ROOM_MAX_CHARS: usize = 100;

#[derive(Debug, Deserialize)]
struct RawScheduleImport {
    #[serde(default)]
    lessons: Vec<RawLesson>,
    #[serde(default)]
    total_slots: Option<i32>,
}

#[derive(Debug, Deserialize)]
struct RawLesson {
    day: i32,
    slot: i32,
    #[serde(default = "default_duration")]
    duration: i32,
    #[serde(default)]
    room: Option<String>,
    #[serde(default, alias = "subject_id")]
    subject_key: Option<String>,
    #[serde(default, alias = "course_id")]
    course_key: Option<String>,
    #[serde(default)]
    subject_label: Option<String>,
    #[serde(default)]
    is_dalton: bool,
}

const fn default_duration() -> i32 {
    1
}

struct KeyIndex<'a> {
    subjects_by_key: HashMap<String, &'a SubjectDto>,
    subjects_by_id: HashMap<Uuid, &'a SubjectDto>,
    courses_by_key: HashMap<String, (Uuid, &'a super::dto::CourseDto)>,
}

impl<'a> KeyIndex<'a> {
    fn build(subjects: &'a [SubjectDto]) -> Self {
        let mut subjects_by_key = HashMap::with_capacity(subjects.len());
        let mut subjects_by_id = HashMap::with_capacity(subjects.len());
        let mut courses_by_key = HashMap::new();
        let mut course_counter = 0usize;

        for (i, subject) in subjects.iter().enumerate() {
            subjects_by_key.insert(format!("s{i}"), subject);
            subjects_by_id.insert(subject.id, subject);
            for course in &subject.courses {
                courses_by_key.insert(format!("c{course_counter}"), (subject.id, course));
                course_counter += 1;
            }
        }

        Self {
            subjects_by_key,
            subjects_by_id,
            courses_by_key,
        }
    }
}

/// Calls `gemini-4-hydrogen` on `image` and maps the extracted lessons onto the
/// group's real subjects and courses.
pub async fn extract_from_image(
    gemini: &Gemini,
    image: &NormalizedImage,
    group_type: GroupType,
    dalton_enabled: bool,
    current_total_slots: i32,
    subjects: &[SubjectDto],
) -> AppResult<ImportedScheduleDto> {
    if !gemini.generation_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let index = KeyIndex::build(subjects);
    let prompt = build_prompt(group_type, dalton_enabled, current_total_slots, subjects);
    let raw: RawScheduleImport = gemini
        .interact_json(
            vec![
                InputContent::image(&image.bytes, image.encoding.mime_type()),
                InputContent::text(prompt),
            ],
            Some(
                "You read photos and screenshots of school timetables and output strictly valid \
                 JSON matching the provided schema. Always fill subject_label with the text shown \
                 in the timetable cell, and use only subject_key / course_key values from the \
                 provided list (like s0, s1, c0, c1).",
            ),
            Some("low"),
            response_schema(),
        )
        .await
        .map_err(|err| {
            tracing::warn!("Gemini schedule image import failed: {err}");
            match err {
                GeminiError::NotConfigured => AppError::Upstream {
                    code: ErrorCode::GeminiNotConfigured,
                    message: "Gemini API key is not configured.",
                },
                _ => AppError::Upstream {
                    code: ErrorCode::GeminiUnreachable,
                    message: "Couldn't read the schedule from the image.",
                },
            }
        })?;

    Ok(sanitize(
        raw,
        dalton_enabled,
        current_total_slots,
        subjects,
        &index,
    ))
}

fn build_prompt(
    group_type: GroupType,
    dalton_enabled: bool,
    current_total_slots: i32,
    subjects: &[SubjectDto],
) -> String {
    use std::fmt::Write;

    let mut out = String::new();
    let _ = writeln!(
        out,
        "Extract every weekly lesson shown in this school timetable image."
    );
    let _ = writeln!(out, "Rules:");
    let _ = writeln!(
        out,
        "- `day`: 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday. Ignore weekend columns."
    );
    let _ = writeln!(
        out,
        "- `slot`: 1-based starting period (1 to {MAX_SLOT}). Current schedule has {current_total_slots} periods per day; set `total_slots` if the image shows more periods."
    );
    let _ = writeln!(
        out,
        "- `duration`: number of consecutive periods the lesson spans (e.g. a double lesson in periods 1 and 2 is slot=1, duration=2)."
    );
    let _ = writeln!(
        out,
        "- `room`: room identifier if shown (e.g. 'A101', 'R204', 'TH1'), otherwise null."
    );
    if dalton_enabled {
        let _ = writeln!(
            out,
            "- Dalton is ENABLED for this group: for Dalton / Flex / self-study Dalton periods, set `is_dalton: true` and leave `subject_key` and `course_key` null."
        );
    } else {
        let _ = writeln!(
            out,
            "- Dalton is DISABLED for this group: always set `is_dalton: false`."
        );
    }
    if group_type == GroupType::Abitur {
        let _ = writeln!(
            out,
            "- This is an Abitur (upper secondary) group where lessons often belong to specific courses (GK/LK/ZK). Match `course_key` when the timetable identifies a specific course or teacher."
        );
    }
    let _ = writeln!(
        out,
        "- Match each lesson to one of the group's existing subjects below by setting `subject_key` (e.g. 's0') and `course_key` (e.g. 'c0') when applicable. Built-in subject names are English keys (e.g. 'math' matches Mathe/Mathematik/M, 'german' matches Deutsch/D, 'english' matches Englisch/E, 'pe' matches Sport/Sp, 'computer_science' matches Informatik/IF, etc.)."
    );
    let _ = writeln!(
        out,
        "- Always set `subject_label` to the subject text printed in the timetable cell. If a lesson's subject is NOT in the group's list, set `subject_key: null`."
    );
    let _ = writeln!(out, "\nGROUP SUBJECTS AND COURSES:");

    if subjects.is_empty() {
        let _ = writeln!(out, "(none configured yet)");
    } else {
        let mut course_counter = 0usize;
        for (i, subject) in subjects.iter().enumerate() {
            let _ = write!(out, "- subject_key=s{i} name={:?}", subject.name);
            if !subject.courses.is_empty() {
                let _ = write!(out, " courses=[");
                for (j, course) in subject.courses.iter().enumerate() {
                    if j > 0 {
                        let _ = write!(out, ", ");
                    }
                    let _ = write!(
                        out,
                        "{{course_key=c{course_counter}, name={:?}",
                        course.name
                    );
                    if let Some(ct) = course.course_type {
                        let _ = write!(out, ", type={ct:?}");
                    }
                    let _ = write!(out, "}}");
                    course_counter += 1;
                }
                let _ = write!(out, "]");
            }
            let _ = writeln!(out);
        }
    }

    out
}

fn response_schema() -> serde_json::Value {
    serde_json::json!({
        "type": "object",
        "properties": {
            "lessons": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "day": { "type": "integer", "minimum": 1, "maximum": 5 },
                        "slot": { "type": "integer", "minimum": 1, "maximum": 15 },
                        "duration": { "type": "integer", "minimum": 1, "maximum": 15 },
                        "room": { "type": ["string", "null"] },
                        "subject_key": { "type": ["string", "null"] },
                        "course_key": { "type": ["string", "null"] },
                        "subject_label": { "type": ["string", "null"] },
                        "is_dalton": { "type": "boolean" }
                    },
                    "required": ["day", "slot", "duration", "is_dalton"]
                }
            },
            "total_slots": { "type": ["integer", "null"], "minimum": 1, "maximum": 15 }
        },
        "required": ["lessons"]
    })
}

fn sanitize(
    raw: RawScheduleImport,
    dalton_enabled: bool,
    current_total_slots: i32,
    subjects: &[SubjectDto],
    index: &KeyIndex<'_>,
) -> ImportedScheduleDto {
    let mut lessons = Vec::new();
    let mut unmatched_subjects = Vec::new();
    let mut seen_unmatched: HashSet<String> = HashSet::new();
    let mut skipped_lessons = 0usize;
    let mut max_slot_seen = current_total_slots;

    for entry in raw.lessons {
        if lessons.len() >= MAX_IMPORTED_LESSONS {
            break;
        }
        if !(1..=5).contains(&entry.day) || !(1..=MAX_SLOT).contains(&entry.slot) {
            continue;
        }
        let max_duration = MAX_SLOT - entry.slot + 1;
        let duration = entry.duration.clamp(1, max_duration);
        let room = entry
            .room
            .map(|r| r.trim().chars().take(ROOM_MAX_CHARS).collect::<String>())
            .filter(|r| !r.is_empty());

        if entry.is_dalton && dalton_enabled {
            max_slot_seen = max_slot_seen.max(entry.slot + duration - 1);
            lessons.push(ImportedLessonDto {
                day: entry.day,
                slot: entry.slot,
                duration,
                room,
                subject_id: None,
                subject_name: None,
                course_id: None,
                course_name: None,
                is_dalton: true,
            });
            continue;
        }

        let matched_subject = resolve_subject(
            entry.subject_key.as_deref(),
            entry.subject_label.as_deref(),
            subjects,
            index,
        );

        let Some(subject) = matched_subject else {
            skipped_lessons += 1;
            if let Some(label) = entry
                .subject_label
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                let key = label.to_lowercase();
                if seen_unmatched.insert(key) {
                    unmatched_subjects.push(label.to_owned());
                }
            }
            continue;
        };

        let matched_course = resolve_course(entry.course_key.as_deref(), subject, index);

        max_slot_seen = max_slot_seen.max(entry.slot + duration - 1);
        lessons.push(ImportedLessonDto {
            day: entry.day,
            slot: entry.slot,
            duration,
            room,
            subject_id: Some(subject.id),
            subject_name: Some(subject.name.clone()),
            course_id: matched_course.map(|c| c.id),
            course_name: matched_course.map(|c| c.name.clone()),
            is_dalton: false,
        });
    }

    let detected_total = raw
        .total_slots
        .filter(|s| (1..=MAX_SLOT).contains(s))
        .unwrap_or(max_slot_seen)
        .max(max_slot_seen);
    let suggested_total_slots = (detected_total > current_total_slots).then_some(detected_total);

    ImportedScheduleDto {
        lessons,
        unmatched_subjects,
        skipped_lessons,
        suggested_total_slots,
    }
}

fn resolve_subject<'a>(
    raw_key: Option<&str>,
    raw_label: Option<&str>,
    subjects: &'a [SubjectDto],
    index: &KeyIndex<'a>,
) -> Option<&'a SubjectDto> {
    if let Some(key) = raw_key.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(s) = index.subjects_by_key.get(&key.to_ascii_lowercase()) {
            return Some(*s);
        }
        if let Ok(id) = Uuid::parse_str(key)
            && let Some(s) = index.subjects_by_id.get(&id)
        {
            return Some(*s);
        }
        if let Some(s) = match_subject_by_text(key, subjects) {
            return Some(s);
        }
    }

    raw_label
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|label| match_subject_by_text(label, subjects))
}

fn resolve_course<'a>(
    raw_key: Option<&str>,
    subject: &'a SubjectDto,
    index: &KeyIndex<'a>,
) -> Option<&'a super::dto::CourseDto> {
    let key = raw_key.map(str::trim).filter(|s| !s.is_empty())?;
    if let Some((subject_id, course)) = index.courses_by_key.get(&key.to_ascii_lowercase())
        && *subject_id == subject.id
    {
        return Some(*course);
    }
    if let Ok(cid) = Uuid::parse_str(key)
        && let Some(course) = subject.courses.iter().find(|c| c.id == cid)
    {
        return Some(course);
    }
    let lower = key.to_lowercase();
    subject
        .courses
        .iter()
        .find(|c| c.name.trim().to_lowercase() == lower)
}

fn match_subject_by_text<'a>(text: &str, subjects: &'a [SubjectDto]) -> Option<&'a SubjectDto> {
    let normalized = normalize_token(text);
    if normalized.is_empty() {
        return None;
    }

    // 1. Direct match against subject name (built-in key or custom name).
    if let Some(s) = subjects
        .iter()
        .find(|s| normalize_token(&s.name) == normalized)
    {
        return Some(s);
    }

    // 2. Match via common German/English timetable abbreviations and aliases.
    let canonical_candidates = canonical_subject_keys(&normalized);
    if !canonical_candidates.is_empty()
        && let Some(s) = subjects.iter().find(|s| {
            let key = normalize_token(&s.name);
            canonical_candidates.contains(&key.as_str())
        })
    {
        return Some(s);
    }

    // 3. First token of labels like "Mathe LK" or "Bio (GK)" when unambiguous.
    if let Some(first_word) = text.split_whitespace().next() {
        let first_norm = normalize_token(first_word);
        if !first_norm.is_empty() && first_norm != normalized {
            if let Some(s) = subjects
                .iter()
                .find(|s| normalize_token(&s.name) == first_norm)
            {
                return Some(s);
            }
            let first_candidates = canonical_subject_keys(&first_norm);
            if !first_candidates.is_empty() {
                return subjects.iter().find(|s| {
                    let key = normalize_token(&s.name);
                    first_candidates.contains(&key.as_str())
                });
            }
        }
    }

    None
}

fn normalize_token(input: &str) -> String {
    input
        .trim()
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '_')
        .collect()
}

fn canonical_subject_keys(token: &str) -> &'static [&'static str] {
    match token {
        "m" | "ma" | "mathe" | "mathematik" | "mathematics" | "maths" => &["math"],
        "d" | "de" | "deu" | "deutsch" => &["german"],
        "e" | "en" | "eng" | "engl" | "englisch" => &["english"],
        "bi" | "bio" | "biologie" => &["biology"],
        "ph" | "phy" | "physik" => &["physics"],
        "ch" | "che" | "chemie" => &["chemistry"],
        "ge" | "ges" | "gesch" | "geschichte" => &["history"],
        "ek" | "geo" | "erdkunde" | "geographie" | "geografie" => &["geography"],
        "ku" | "kunst" => &["art"],
        "mu" | "musik" => &["music"],
        "sp" | "spo" | "sport" | "physicaleducation" => &["pe"],
        "if" | "inf" | "info" | "informatik" | "cs" | "computerscience" => &["computer_science"],
        "f" | "fr" | "franz" | "französisch" | "franzoesisch" => &["french"],
        "spa" | "span" | "spanisch" => &["spanish"],
        "l" | "la" | "lat" | "latein" => &["latin"],
        "rel" | "reli" | "religion" | "kr" | "er" | "ev" | "kath" | "evr" | "kathr" => {
            &["religion"]
        }
        "eth" | "ethik" => &["ethics"],
        "pl" | "phi" | "phil" | "philosophie" => &["philosophy"],
        "pw" | "pol" | "politik" | "powi" | "pgw" => &["politics", "social_sciences"],
        "sw" | "sowi" | "sozialwissenschaften" | "sozialkunde" | "gemeinschaftskunde" | "gk" => {
            &["social_sciences", "politics"]
        }
        "wi" | "wipo" | "wirtschaft" => &["economics"],
        "pa" | "päd" | "paed" | "pädagogik" | "paedagogik" | "ew" | "erziehungswissenschaft" => {
            &["pedagogy"]
        }
        "psy" | "psychologie" => &["psychology"],
        _ => &[],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{common::group_type::SubjectCategory, schedule::dto::CourseDto};

    #[test]
    fn validates_subject_and_course_keys_and_tracks_unmatched() {
        let math_id = Uuid::from_u128(10);
        let course_id = Uuid::from_u128(20);
        let bio_id = Uuid::from_u128(30);
        let subjects = vec![
            SubjectDto {
                id: math_id,
                name: "math".to_owned(),
                category: SubjectCategory::Core,
                is_dalton: false,
                courses: vec![CourseDto {
                    id: course_id,
                    name: "LK1".to_owned(),
                    course_type: None,
                }],
            },
            SubjectDto {
                id: bio_id,
                name: "biology".to_owned(),
                category: SubjectCategory::Core,
                is_dalton: false,
                courses: vec![],
            },
        ];
        let index = KeyIndex::build(&subjects);

        let raw = RawScheduleImport {
            lessons: vec![
                RawLesson {
                    day: 1,
                    slot: 1,
                    duration: 2,
                    room: Some("  A101 ".to_owned()),
                    subject_key: Some("s0".to_owned()),
                    course_key: Some("c0".to_owned()),
                    subject_label: Some("Mathe".to_owned()),
                    is_dalton: false,
                },
                // Fallback match by abbreviation in subject_label when subject_key is missing
                RawLesson {
                    day: 1,
                    slot: 3,
                    duration: 1,
                    room: Some("B201".to_owned()),
                    subject_key: None,
                    course_key: None,
                    subject_label: Some("Bio".to_owned()),
                    is_dalton: false,
                },
                // Unknown subject -> skipped & reported
                RawLesson {
                    day: 2,
                    slot: 3,
                    duration: 1,
                    room: None,
                    subject_key: Some("s99".to_owned()),
                    course_key: None,
                    subject_label: Some("Kunst".to_owned()),
                    is_dalton: false,
                },
                // Dalton allowed when enabled
                RawLesson {
                    day: 3,
                    slot: 9,
                    duration: 1,
                    room: Some("B2".to_owned()),
                    subject_key: None,
                    course_key: None,
                    subject_label: None,
                    is_dalton: true,
                },
                // Weekend ignored
                RawLesson {
                    day: 6,
                    slot: 1,
                    duration: 1,
                    room: None,
                    subject_key: Some("s0".to_owned()),
                    course_key: None,
                    subject_label: None,
                    is_dalton: false,
                },
            ],
            total_slots: Some(9),
        };

        let result = sanitize(raw, true, 8, &subjects, &index);
        assert_eq!(result.lessons.len(), 3);
        assert_eq!(result.lessons[0].room.as_deref(), Some("A101"));
        assert_eq!(result.lessons[0].course_id, Some(course_id));
        assert_eq!(result.lessons[1].subject_id, Some(bio_id));
        assert!(result.lessons[2].is_dalton);
        assert_eq!(result.skipped_lessons, 1);
        assert_eq!(result.unmatched_subjects, vec!["Kunst"]);
        assert_eq!(result.suggested_total_slots, Some(9));
    }
}
