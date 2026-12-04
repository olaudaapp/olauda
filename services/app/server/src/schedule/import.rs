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
    #[serde(default)]
    subject_id: Option<String>,
    #[serde(default)]
    course_id: Option<String>,
    #[serde(default)]
    subject_label: Option<String>,
    #[serde(default)]
    is_dalton: bool,
}

const fn default_duration() -> i32 {
    1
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
    if !gemini.is_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let prompt = build_prompt(group_type, dalton_enabled, current_total_slots, subjects);
    let raw: RawScheduleImport = gemini
        .interact_json(
            vec![
                InputContent::image(&image.bytes, image.encoding.mime_type()),
                InputContent::text(prompt),
            ],
            Some(
                "You read photos and screenshots of school timetables and output strictly valid \
                 JSON matching the provided schema. Never invent subject_id or course_id values \
                 that are not present in the provided list.",
            ),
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

    Ok(sanitize(raw, dalton_enabled, current_total_slots, subjects))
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
            "- Dalton is ENABLED for this group: for Dalton / Flex / self-study Dalton periods, set `is_dalton: true` and leave `subject_id` and `course_id` null."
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
            "- This is an Abitur (upper secondary) group where lessons often belong to specific courses (GK/LK/ZK). Match `course_id` when the timetable identifies a specific course or teacher."
        );
    }
    let _ = writeln!(
        out,
        "- Match each lesson to one of the group's existing subjects below by setting `subject_id` (and `course_id` when applicable). Built-in subject names are English keys (e.g. 'math' matches Mathe/Mathematik/M, 'german' matches Deutsch/D, 'english' matches Englisch/E, 'pe' matches Sport/Sp, 'computer_science' matches Informatik/IF, etc.)."
    );
    let _ = writeln!(
        out,
        "- If a lesson's subject is NOT in the group's list, set `subject_id: null` and put the subject name from the image in `subject_label`."
    );
    let _ = writeln!(out, "\nGROUP SUBJECTS AND COURSES:");

    if subjects.is_empty() {
        let _ = writeln!(out, "(none configured yet)");
    } else {
        for subject in subjects {
            let _ = write!(out, "- subject_id={} name={:?}", subject.id, subject.name);
            if !subject.courses.is_empty() {
                let _ = write!(out, " courses=[");
                for (i, course) in subject.courses.iter().enumerate() {
                    if i > 0 {
                        let _ = write!(out, ", ");
                    }
                    let _ = write!(out, "{{course_id={}, name={:?}", course.id, course.name);
                    if let Some(ct) = course.course_type {
                        let _ = write!(out, ", type={ct:?}");
                    }
                    let _ = write!(out, "}}");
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
                        "subject_id": { "type": ["string", "null"] },
                        "course_id": { "type": ["string", "null"] },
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
) -> ImportedScheduleDto {
    let subject_map: HashMap<Uuid, &SubjectDto> = subjects.iter().map(|s| (s.id, s)).collect();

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

        let matched_subject = entry
            .subject_id
            .as_deref()
            .and_then(|id| Uuid::parse_str(id.trim()).ok())
            .and_then(|id| subject_map.get(&id).copied());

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

        let matched_course = entry
            .course_id
            .as_deref()
            .and_then(|id| Uuid::parse_str(id.trim()).ok())
            .and_then(|cid| subject.courses.iter().find(|c| c.id == cid));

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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{common::group_type::SubjectCategory, schedule::dto::CourseDto};

    #[test]
    fn validates_subject_and_course_ids_and_tracks_unmatched() {
        let math_id = Uuid::from_u128(10);
        let course_id = Uuid::from_u128(20);
        let subjects = vec![SubjectDto {
            id: math_id,
            name: "math".to_owned(),
            category: SubjectCategory::Core,
            is_dalton: false,
            courses: vec![CourseDto {
                id: course_id,
                name: "LK1".to_owned(),
                course_type: None,
            }],
        }];

        let raw = RawScheduleImport {
            lessons: vec![
                RawLesson {
                    day: 1,
                    slot: 1,
                    duration: 2,
                    room: Some("  A101 ".to_owned()),
                    subject_id: Some(math_id.to_string()),
                    course_id: Some(course_id.to_string()),
                    subject_label: None,
                    is_dalton: false,
                },
                // Unknown subject -> skipped & reported
                RawLesson {
                    day: 2,
                    slot: 3,
                    duration: 1,
                    room: None,
                    subject_id: Some(Uuid::from_u128(999).to_string()),
                    course_id: None,
                    subject_label: Some("Kunst".to_owned()),
                    is_dalton: false,
                },
                // Dalton allowed when enabled
                RawLesson {
                    day: 3,
                    slot: 9,
                    duration: 1,
                    room: Some("B2".to_owned()),
                    subject_id: None,
                    course_id: None,
                    subject_label: None,
                    is_dalton: true,
                },
                // Weekend ignored
                RawLesson {
                    day: 6,
                    slot: 1,
                    duration: 1,
                    room: None,
                    subject_id: Some(math_id.to_string()),
                    course_id: None,
                    subject_label: None,
                    is_dalton: false,
                },
            ],
            total_slots: Some(9),
        };

        let result = sanitize(raw, true, 8, &subjects);
        assert_eq!(result.lessons.len(), 2);
        assert_eq!(result.lessons[0].room.as_deref(), Some("A101"));
        assert_eq!(result.lessons[0].course_id, Some(course_id));
        assert!(result.lessons[1].is_dalton);
        assert_eq!(result.skipped_lessons, 1);
        assert_eq!(result.unmatched_subjects, vec!["Kunst"]);
        assert_eq!(result.suggested_total_slots, Some(9));
    }
}
