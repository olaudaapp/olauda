//! Extracts a full weekly timetable—subjects, courses, daily times/breaks,
//! and lessons—from an uploaded image using `gemini-helium` at `low`
//! thinking with structured JSON output.

use super::dto::{
    CourseDto, DetectedScheduleConfigDto, ImportedLessonDto, ImportedScheduleDto, SubjectDto,
};
use crate::{
    agents::subject_names::built_in_subject_key,
    assets::image::NormalizedImage,
    common::{
        gemini::{Gemini, GeminiError, HELIUM_MODEL, InputContent},
        group_type::{CourseType, GroupType, SubjectCategory, resolve_course_type},
        names::{COURSE_NAME_MAX_CHARS, DisplayName, SUBJECT_NAME_MAX_CHARS},
        school_week::{AbWeek, is_weekday},
    },
    error::{AppError, AppResult, ErrorCode},
    group::dto::{ScheduleConfigDto, ShortDayTimesDto},
};
use chrono::{NaiveTime, Timelike};
use serde::Deserialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use uuid::Uuid;

const MAX_IMPORTED_LESSONS: usize = 250;
const MAX_SLOT: i32 = 15;
const MIN_LESSON_MINS: i32 = 10;
const MAX_LESSON_MINS: i32 = 120;
const MAX_BREAK_MINS: i32 = 180;
const ROOM_MAX_CHARS: usize = 100;
const MAX_NEW_SUBJECTS: usize = 40;
const MAX_NEW_COURSES_PER_SUBJECT: usize = 30;

#[derive(Debug, Deserialize)]
pub struct RawScheduleImport {
    #[serde(default)]
    subjects: Vec<RawSubject>,
    #[serde(default)]
    new_courses: Vec<RawAttachedCourse>,
    #[serde(default)]
    schedule_config: Option<RawScheduleConfig>,
    #[serde(default)]
    lessons: Vec<RawLesson>,
    #[serde(default)]
    total_slots: Option<i32>,
}

#[derive(Debug, Deserialize)]
struct RawSubject {
    key: String,
    name: String,
    #[serde(default)]
    category: Option<String>,
    #[serde(default)]
    is_dalton: bool,
    #[serde(default)]
    courses: Vec<RawCourse>,
}

#[derive(Debug, Deserialize)]
struct RawCourse {
    key: String,
    name: String,
    #[serde(default)]
    course_type: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawAttachedCourse {
    key: String,
    subject_key: String,
    name: String,
    #[serde(default)]
    course_type: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawScheduleConfig {
    #[serde(default)]
    start_time: Option<String>,
    #[serde(default)]
    lesson_duration_mins: Option<i32>,
    #[serde(default)]
    total_slots: Option<i32>,
    #[serde(default)]
    breaks: Option<Vec<RawBreak>>,
    #[serde(default)]
    day_breaks: Option<Vec<RawDayBreaks>>,
}

#[derive(Debug, Deserialize)]
struct RawBreak {
    after_slot: i32,
    duration_mins: i32,
}

#[derive(Debug, Deserialize)]
struct RawDayBreaks {
    day: i32,
    #[serde(default)]
    breaks: Vec<RawBreak>,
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
    #[serde(default)]
    ab_week: Option<String>,
}

const fn default_duration() -> i32 {
    1
}

/// A subject (and any courses under it) to create in the group before mapping
/// lessons onto real database IDs.
#[derive(Debug, Clone)]
pub struct PlannedSubject {
    pub name: DisplayName,
    pub category: SubjectCategory,
    pub is_dalton: bool,
    pub courses: Vec<PlannedCourse>,
}

#[derive(Debug, Clone)]
pub struct PlannedCourse {
    pub name: DisplayName,
    pub course_type: Option<CourseType>,
}

/// A course to attach to a subject that already exists in the group.
#[derive(Debug, Clone)]
pub struct PlannedExistingCourse {
    pub subject_id: Uuid,
    pub name: DisplayName,
    pub course_type: Option<CourseType>,
}

/// All subjects and courses extracted from the image that do not exist in the
/// group yet, plus lookup maps from model keys (`new_s0`, `new_c0`) to their
/// normalized target names so lessons can resolve them after creation.
#[derive(Debug, Default)]
pub struct ProvisioningPlan {
    pub new_subjects: Vec<PlannedSubject>,
    pub courses_for_existing: Vec<PlannedExistingCourse>,
    /// Model `subject_key` -> normalized subject name (lowercase lookup).
    subject_key_names: HashMap<String, String>,
    /// Model `subject_key` values that turned out to mean Dalton.
    dalton_subject_keys: HashSet<String>,
    /// Model `course_key` -> (normalized subject name, normalized course name).
    course_key_names: HashMap<String, (String, String)>,
}

/// Calls `gemini-helium` at `low` thinking on `image` and returns the raw
/// structured timetable extraction.
pub async fn extract_raw_from_image(
    gemini: &Gemini,
    image: &NormalizedImage,
    group_type: GroupType,
    dalton_enabled: bool,
    current_config: &ScheduleConfigDto,
    subjects: &[SubjectDto],
) -> AppResult<RawScheduleImport> {
    if !gemini.generation_configured() {
        return Err(AppError::Upstream {
            code: ErrorCode::GeminiNotConfigured,
            message: "Gemini API key is not configured.",
        });
    }

    let prompt = build_prompt(group_type, dalton_enabled, current_config, subjects);
    gemini
        .interact_json(
            HELIUM_MODEL,
            vec![
                InputContent::image(&image.bytes, image.encoding.mime_type()),
                InputContent::text(prompt),
            ],
            Some(
                "You analyze photos and screenshots of school timetables and return strictly \
                 valid JSON matching the provided schema. Extract every visible weekly lesson, \
                 the daily time grid (start time, lesson length, breaks, and periods per day) \
                 when printed or clearly inferable, and every missing subject and course needed \
                 to represent the timetable cleanly.",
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
        })
}

/// Builds a deduplicated, validated plan of new subjects and courses to create
/// from `raw` before finalizing lessons.
pub fn plan_provisioning(
    raw: &RawScheduleImport,
    group_type: GroupType,
    dalton_enabled: bool,
    existing_subjects: &[SubjectDto],
) -> ProvisioningPlan {
    let mut plan = ProvisioningPlan::default();

    let mut existing_by_norm: HashMap<String, &SubjectDto> = HashMap::new();
    let mut existing_by_key: HashMap<String, &SubjectDto> = HashMap::new();
    for (i, subject) in existing_subjects.iter().enumerate() {
        existing_by_key.insert(format!("s{i}"), subject);
        existing_by_norm.insert(subject_dedup_key(&subject.name), subject);
    }

    // Track already-planned subjects by dedup key -> index in `plan.new_subjects`.
    let mut planned_index: HashMap<String, usize> = HashMap::new();
    // Track course names already existing or planned per subject dedup key.
    let mut seen_courses: HashMap<String, HashSet<String>> = HashMap::new();
    for subject in existing_subjects {
        let subj_key = subject_dedup_key(&subject.name);
        let set = seen_courses.entry(subj_key).or_default();
        for course in &subject.courses {
            set.insert(course.name.trim().to_lowercase());
        }
    }

    for raw_sub in &raw.subjects {
        let model_key = raw_sub.key.trim().to_ascii_lowercase();
        let Some(canonical) = canonicalize_subject_name(&raw_sub.name) else {
            continue;
        };

        if canonical.eq_ignore_ascii_case("dalton") {
            if !model_key.is_empty() {
                plan.dalton_subject_keys.insert(model_key);
            }
            continue;
        }

        let Some(display_name) = clean_display_name(&canonical, SUBJECT_NAME_MAX_CHARS) else {
            continue;
        };
        let dedup_key = subject_dedup_key(display_name.as_str());

        if !model_key.is_empty() {
            plan.subject_key_names.insert(model_key, dedup_key.clone());
        }

        if let Some(existing) = existing_by_norm.get(&dedup_key) {
            // Merge any newly spotted courses onto the existing subject.
            let course_set = seen_courses.entry(dedup_key.clone()).or_default();
            for raw_course in &raw_sub.courses {
                if course_set.len() >= MAX_NEW_COURSES_PER_SUBJECT {
                    break;
                }
                let course_type = resolve_planned_course_type(
                    group_type,
                    existing.category,
                    &raw_course.course_type,
                );
                let Some(course_name) =
                    normalize_planned_course_name(&raw_course.name, course_type, course_set)
                else {
                    continue;
                };
                let c_norm = course_name.as_str().to_lowercase();
                let c_key = raw_course.key.trim().to_ascii_lowercase();
                if !c_key.is_empty() {
                    plan.course_key_names
                        .insert(c_key, (dedup_key.clone(), c_norm.clone()));
                }
                if course_set.insert(c_norm) {
                    plan.courses_for_existing.push(PlannedExistingCourse {
                        subject_id: existing.id,
                        name: course_name,
                        course_type,
                    });
                }
            }
            continue;
        }

        let idx = if let Some(&idx) = planned_index.get(&dedup_key) {
            idx
        } else {
            if plan.new_subjects.len() >= MAX_NEW_SUBJECTS {
                continue;
            }
            let has_multiple_courses = raw_sub.courses.len() >= 2;
            let category = resolve_planned_category(
                group_type,
                raw_sub.category.as_deref(),
                has_multiple_courses,
            );
            let idx = plan.new_subjects.len();
            plan.new_subjects.push(PlannedSubject {
                name: display_name,
                category,
                is_dalton: dalton_enabled && raw_sub.is_dalton,
                courses: Vec::new(),
            });
            planned_index.insert(dedup_key.clone(), idx);
            idx
        };

        let category = plan.new_subjects[idx].category;
        let course_set = seen_courses.entry(dedup_key.clone()).or_default();
        for raw_course in &raw_sub.courses {
            if plan.new_subjects[idx].courses.len() >= MAX_NEW_COURSES_PER_SUBJECT {
                break;
            }
            let course_type =
                resolve_planned_course_type(group_type, category, &raw_course.course_type);
            let Some(course_name) =
                normalize_planned_course_name(&raw_course.name, course_type, course_set)
            else {
                continue;
            };
            let c_norm = course_name.as_str().to_lowercase();
            let c_key = raw_course.key.trim().to_ascii_lowercase();
            if !c_key.is_empty() {
                plan.course_key_names
                    .insert(c_key, (dedup_key.clone(), c_norm.clone()));
            }
            if course_set.insert(c_norm) {
                plan.new_subjects[idx].courses.push(PlannedCourse {
                    name: course_name,
                    course_type,
                });
            }
        }
    }

    // Courses attached explicitly to existing subjects (or newly planned ones).
    for attached in &raw.new_courses {
        let c_key = attached.key.trim().to_ascii_lowercase();
        let target_key = attached.subject_key.trim().to_ascii_lowercase();

        if let Some(existing) = existing_by_key.get(&target_key) {
            let dedup_key = subject_dedup_key(&existing.name);
            let course_type =
                resolve_planned_course_type(group_type, existing.category, &attached.course_type);
            let course_set = seen_courses.entry(dedup_key.clone()).or_default();
            let Some(course_name) =
                normalize_planned_course_name(&attached.name, course_type, course_set)
            else {
                continue;
            };
            let c_norm = course_name.as_str().to_lowercase();
            if !c_key.is_empty() {
                plan.course_key_names
                    .insert(c_key, (dedup_key, c_norm.clone()));
            }
            if course_set.len() < MAX_NEW_COURSES_PER_SUBJECT && course_set.insert(c_norm) {
                plan.courses_for_existing.push(PlannedExistingCourse {
                    subject_id: existing.id,
                    name: course_name,
                    course_type,
                });
            }
        } else if let Some(dedup_key) = plan.subject_key_names.get(&target_key).cloned()
            && let Some(&idx) = planned_index.get(&dedup_key)
        {
            let category = plan.new_subjects[idx].category;
            let course_type =
                resolve_planned_course_type(group_type, category, &attached.course_type);
            let course_set = seen_courses.entry(dedup_key.clone()).or_default();
            let Some(course_name) =
                normalize_planned_course_name(&attached.name, course_type, course_set)
            else {
                continue;
            };
            let c_norm = course_name.as_str().to_lowercase();
            if !c_key.is_empty() {
                plan.course_key_names
                    .insert(c_key, (dedup_key, c_norm.clone()));
            }
            if plan.new_subjects[idx].courses.len() < MAX_NEW_COURSES_PER_SUBJECT
                && course_set.insert(c_norm)
            {
                plan.new_subjects[idx].courses.push(PlannedCourse {
                    name: course_name,
                    course_type,
                });
            }
        }
    }

    // Safety net: if a lesson carries a `subject_label` that the model forgot
    // to list under `subjects`, plan a subject for it too so no lesson is lost.
    for lesson in &raw.lessons {
        if lesson.is_dalton {
            continue;
        }
        let has_known_key = lesson
            .subject_key
            .as_deref()
            .map(|k| k.trim().to_ascii_lowercase())
            .is_some_and(|k| {
                existing_by_key.contains_key(&k)
                    || plan.subject_key_names.contains_key(&k)
                    || plan.dalton_subject_keys.contains(&k)
            });
        if has_known_key {
            continue;
        }
        let Some(label) = lesson
            .subject_label
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        let Some(canonical) = canonicalize_subject_name(label) else {
            continue;
        };
        if canonical.eq_ignore_ascii_case("dalton") {
            continue;
        }
        let Some(display_name) = clean_display_name(&canonical, SUBJECT_NAME_MAX_CHARS) else {
            continue;
        };
        let dedup_key = subject_dedup_key(display_name.as_str());
        if existing_by_norm.contains_key(&dedup_key) || planned_index.contains_key(&dedup_key) {
            continue;
        }
        if plan.new_subjects.len() >= MAX_NEW_SUBJECTS {
            break;
        }
        let idx = plan.new_subjects.len();
        plan.new_subjects.push(PlannedSubject {
            name: display_name,
            category: group_type.default_category(),
            is_dalton: false,
            courses: Vec::new(),
        });
        planned_index.insert(dedup_key, idx);
    }

    plan
}

/// Summary of what provisioning actually created in the group.
#[derive(Debug, Default)]
pub struct ProvisionedOutcome {
    pub created_subjects: Vec<String>,
    pub created_courses: usize,
}

/// Adds a lesson read off the image. One that is there already is not added
/// again; read as the same in the A and in the B week, it is one of every week.
fn add_lesson(lessons: &mut Vec<ImportedLessonDto>, lesson: ImportedLessonDto) {
    let known = lessons.iter_mut().find(|known| {
        let shares_a_week =
            known.ab_week.is_none() || lesson.ab_week.is_none() || known.ab_week == lesson.ab_week;
        (known.day, known.slot) == (lesson.day, lesson.slot)
            && (known.subject_id, known.course_id) == (lesson.subject_id, lesson.course_id)
            && (shares_a_week || (known.duration, &known.room) == (lesson.duration, &lesson.room))
    });
    match known {
        Some(known) if known.ab_week != lesson.ab_week => known.ab_week = None,
        Some(_) => {}
        None => lessons.push(lesson),
    }
}

/// Resolves all lessons and schedule configuration against the group's full
/// subject list (existing + newly provisioned).
pub fn finalize(
    raw: RawScheduleImport,
    dalton_enabled: bool,
    current_config: &ScheduleConfigDto,
    existing_subjects_before: &[SubjectDto],
    all_subjects_after: &[SubjectDto],
    plan: &ProvisioningPlan,
    outcome: ProvisionedOutcome,
) -> ImportedScheduleDto {
    let index = KeyIndex::build(existing_subjects_before, all_subjects_after, plan);

    let mut lessons = Vec::new();
    let mut unmatched_subjects = Vec::new();
    let mut seen_unmatched: HashSet<String> = HashSet::new();
    let mut skipped_lessons = 0usize;

    for entry in raw.lessons {
        if lessons.len() >= MAX_IMPORTED_LESSONS {
            break;
        }
        if !is_weekday(entry.day) || !(1..=MAX_SLOT).contains(&entry.slot) {
            continue;
        }
        let max_duration = MAX_SLOT - entry.slot + 1;
        let duration = entry.duration.clamp(1, max_duration);
        let room = entry
            .room
            .map(|r| {
                r.trim()
                    .chars()
                    .filter(|c| !c.is_control())
                    .take(ROOM_MAX_CHARS)
                    .collect::<String>()
            })
            .filter(|r| !r.is_empty());
        let ab_week = entry.ab_week.as_deref().and_then(parse_ab_week);

        let key_is_dalton = entry.subject_key.as_deref().is_some_and(|k| {
            plan.dalton_subject_keys
                .contains(&k.trim().to_ascii_lowercase())
        });
        let label_is_dalton = entry
            .subject_label
            .as_deref()
            .is_some_and(|l| normalize_token(l) == "dalton");

        if (entry.is_dalton || key_is_dalton || label_is_dalton) && dalton_enabled {
            add_lesson(
                &mut lessons,
                ImportedLessonDto {
                    day: entry.day,
                    slot: entry.slot,
                    duration,
                    room,
                    subject_id: None,
                    subject_name: None,
                    course_id: None,
                    course_name: None,
                    is_dalton: true,
                    ab_week,
                },
            );
            continue;
        }

        let matched_subject = resolve_subject(
            entry.subject_key.as_deref(),
            entry.subject_label.as_deref(),
            all_subjects_after,
            &index,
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

        let matched_course = resolve_course(entry.course_key.as_deref(), subject, &index);
        add_lesson(
            &mut lessons,
            ImportedLessonDto {
                day: entry.day,
                slot: entry.slot,
                duration,
                room,
                subject_id: Some(subject.id),
                subject_name: Some(subject.name.clone()),
                course_id: matched_course.map(|c| c.id),
                course_name: matched_course.map(|c| c.name.clone()),
                is_dalton: false,
                ab_week,
            },
        );
    }

    let max_lesson_end_slot = lessons
        .iter()
        .map(|lesson| lesson.slot + lesson.duration - 1)
        .max()
        .unwrap_or(0);
    let (schedule_config, detected_config) = resolve_schedule_config(
        raw.schedule_config.as_ref(),
        raw.total_slots,
        max_lesson_end_slot,
        current_config,
    );

    // Clamp every lesson's duration so it fits inside `schedule_config.total_slots`.
    for lesson in &mut lessons {
        let max_dur = (schedule_config.total_slots - lesson.slot + 1).max(1);
        lesson.duration = lesson.duration.clamp(1, max_dur);
    }

    let suggested_total_slots = (schedule_config.total_slots > current_config.total_slots)
        .then_some(schedule_config.total_slots);

    ImportedScheduleDto {
        lessons,
        schedule_config,
        detected_config,
        created_subjects: outcome.created_subjects,
        created_courses: outcome.created_courses,
        unmatched_subjects,
        skipped_lessons,
        suggested_total_slots,
    }
}

fn resolve_schedule_config(
    raw_cfg: Option<&RawScheduleConfig>,
    top_level_total_slots: Option<i32>,
    max_lesson_end_slot: i32,
    current: &ScheduleConfigDto,
) -> (ScheduleConfigDto, DetectedScheduleConfigDto) {
    let mut detected = DetectedScheduleConfigDto::default();

    let start_time = raw_cfg
        .and_then(|c| c.start_time.as_deref())
        .and_then(parse_hh_mm)
        .inspect(|_| detected.start_time = true)
        .unwrap_or_else(|| current.start_time.clone());

    let lesson_duration_mins = raw_cfg
        .and_then(|c| c.lesson_duration_mins)
        .filter(|mins| (MIN_LESSON_MINS..=MAX_LESSON_MINS).contains(mins))
        .inspect(|_| detected.lesson_duration_mins = true)
        .unwrap_or(current.lesson_duration_mins);

    let raw_slots = raw_cfg
        .and_then(|c| c.total_slots)
        .or(top_level_total_slots)
        .filter(|slots| (1..=MAX_SLOT).contains(slots));

    let total_slots = match raw_slots {
        Some(slots) => {
            detected.total_slots = true;
            slots.max(max_lesson_end_slot).clamp(1, MAX_SLOT)
        }
        None => {
            if max_lesson_end_slot > current.total_slots {
                detected.total_slots = true;
            }
            current
                .total_slots
                .max(max_lesson_end_slot)
                .clamp(1, MAX_SLOT)
        }
    };

    let mut breaks = filter_breaks_for_slots(&current.breaks, total_slots);
    if let Some(raw_breaks) = raw_cfg.and_then(|c| c.breaks.as_ref()) {
        let parsed = sanitize_break_list(raw_breaks, total_slots);
        if !parsed.is_empty() || detected.start_time || detected.lesson_duration_mins {
            breaks = parsed;
            if !breaks.is_empty() {
                detected.breaks = true;
            }
        }
    }

    let mut day_breaks = filter_day_breaks_for_slots(&current.day_breaks, total_slots);
    if let Some(raw_day_breaks) = raw_cfg.and_then(|c| c.day_breaks.as_ref()) {
        let mut parsed_days = BTreeMap::new();
        for entry in raw_day_breaks {
            if !is_weekday(entry.day) {
                continue;
            }
            let day_map = sanitize_break_list(&entry.breaks, total_slots);
            if day_map != breaks {
                parsed_days.insert(entry.day, day_map);
            }
        }
        if !parsed_days.is_empty() {
            day_breaks = parsed_days;
            detected.breaks = true;
        } else if detected.breaks {
            day_breaks.clear();
        }
    } else if detected.breaks {
        day_breaks.clear();
    }

    let config = ScheduleConfigDto {
        start_time,
        total_slots,
        lesson_duration_mins,
        breaks,
        day_breaks,
        // A timetable says nothing about short days.
        short_day: current.short_day.as_ref().map(|short| ShortDayTimesDto {
            breaks: filter_breaks_for_slots(&short.breaks, total_slots),
            ..short.clone()
        }),
    };

    (config, detected)
}

fn parse_ab_week(raw: &str) -> Option<AbWeek> {
    match raw.trim() {
        "A" | "a" => Some(AbWeek::A),
        "B" | "b" => Some(AbWeek::B),
        _ => None,
    }
}

fn parse_hh_mm(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let time = NaiveTime::parse_from_str(trimmed, "%H:%M")
        .or_else(|_| NaiveTime::parse_from_str(trimmed, "%-H:%M"))
        .ok()?;
    Some(format!("{:02}:{:02}", time.hour(), time.minute()))
}

fn sanitize_break_list(list: &[RawBreak], total_slots: i32) -> BTreeMap<i32, i32> {
    let mut map = BTreeMap::new();
    for brk in list {
        // A break sits between two periods, so it follows a slot strictly below
        // `total_slots`.
        if brk.after_slot >= 1
            && brk.after_slot < total_slots
            && (1..=MAX_BREAK_MINS).contains(&brk.duration_mins)
        {
            map.insert(brk.after_slot, brk.duration_mins);
        }
    }
    map
}

fn filter_breaks_for_slots(breaks: &BTreeMap<i32, i32>, total_slots: i32) -> BTreeMap<i32, i32> {
    breaks
        .iter()
        .filter(|&(&slot, &mins)| {
            slot >= 1 && slot < total_slots && (1..=MAX_BREAK_MINS).contains(&mins)
        })
        .map(|(&slot, &mins)| (slot, mins))
        .collect()
}

fn filter_day_breaks_for_slots(
    day_breaks: &BTreeMap<i32, BTreeMap<i32, i32>>,
    total_slots: i32,
) -> BTreeMap<i32, BTreeMap<i32, i32>> {
    day_breaks
        .iter()
        .filter(|&(&day, _)| is_weekday(day))
        .map(|(&day, breaks)| (day, filter_breaks_for_slots(breaks, total_slots)))
        .collect()
}

struct KeyIndex<'a> {
    subjects_by_key: HashMap<String, &'a SubjectDto>,
    subjects_by_id: HashMap<Uuid, &'a SubjectDto>,
    courses_by_key: HashMap<String, (Uuid, &'a CourseDto)>,
}

impl<'a> KeyIndex<'a> {
    fn build(
        existing_before: &[SubjectDto],
        all_after: &'a [SubjectDto],
        plan: &ProvisioningPlan,
    ) -> Self {
        let mut subjects_by_id: HashMap<Uuid, &'a SubjectDto> =
            HashMap::with_capacity(all_after.len());
        let mut subjects_by_dedup: HashMap<String, &'a SubjectDto> =
            HashMap::with_capacity(all_after.len());
        for subject in all_after {
            subjects_by_id.insert(subject.id, subject);
            subjects_by_dedup.insert(subject_dedup_key(&subject.name), subject);
        }

        let mut subjects_by_key = HashMap::new();
        let mut courses_by_key = HashMap::new();

        // Map existing `s{i}` and `c{j}` keys to their live objects in `all_after`.
        let mut course_counter = 0usize;
        for (i, prev_subject) in existing_before.iter().enumerate() {
            if let Some(&live_subject) = subjects_by_id.get(&prev_subject.id) {
                subjects_by_key.insert(format!("s{i}"), live_subject);
                for prev_course in &prev_subject.courses {
                    if let Some(live_course) =
                        live_subject.courses.iter().find(|c| c.id == prev_course.id)
                    {
                        courses_by_key
                            .insert(format!("c{course_counter}"), (live_subject.id, live_course));
                    }
                    course_counter += 1;
                }
            } else {
                course_counter += prev_subject.courses.len();
            }
        }

        // Map planned `new_s*` keys to their created (or existing) subjects.
        for (model_key, dedup_name) in &plan.subject_key_names {
            if let Some(&live_subject) = subjects_by_dedup.get(dedup_name) {
                subjects_by_key.insert(model_key.clone(), live_subject);
            }
        }

        // Map planned `new_c*` keys to their created (or existing) courses.
        for (model_key, (subj_dedup, course_lower)) in &plan.course_key_names {
            if let Some(&live_subject) = subjects_by_dedup.get(subj_dedup)
                && let Some(live_course) = live_subject
                    .courses
                    .iter()
                    .find(|c| c.name.trim().to_lowercase() == *course_lower)
            {
                courses_by_key.insert(model_key.clone(), (live_subject.id, live_course));
            }
        }

        Self {
            subjects_by_key,
            subjects_by_id,
            courses_by_key,
        }
    }
}

fn build_prompt(
    group_type: GroupType,
    dalton_enabled: bool,
    current_config: &ScheduleConfigDto,
    subjects: &[SubjectDto],
) -> String {
    use std::fmt::Write;

    let mut out = String::new();
    let _ = writeln!(
        out,
        "Analyze this school timetable image thoroughly and extract: \
         (1) any missing subjects and courses shown in the timetable, \
         (2) the daily time grid (start time, lesson length, breaks, and max periods per day) \
         if decipherable from printed times or period rows, and \
         (3) every weekly lesson, on every weekday the timetable shows."
    );

    let _ = writeln!(out, "\n## 1. Subjects and Courses");
    let _ = writeln!(
        out,
        "- Reuse existing group subjects (`s0`, `s1`, ...) and courses (`c0`, `c1`, ...) whenever a lesson matches them."
    );
    let _ = writeln!(
        out,
        "- For any subject shown in the timetable that is NOT in the existing group subjects list below, define it in `subjects` with a unique key like `new_s0`, `new_s1`, ... and reference that key from `lessons`."
    );
    let _ = writeln!(
        out,
        "- BUILT-IN SUBJECT KEYS: If a subject matches one of these built-in subjects, ALWAYS set its `name` to the exact lowercase English key below (never the German/translated word or abbreviation):\n  \
         `art` (Kunst), `biology` (Biologie/Bio), `chemistry` (Chemie/Ch), `homeroom` (Klassenstunde/KL), \
         `cs` (Informatik/IF/Inf), `english` (Englisch/E), `enrichment` (Enrichment), `ethics` (Ethik), \
         `french` (Französisch/F), `geography` (Erdkunde/EK/Geo), `german` (Deutsch/D), `history` (Geschichte/Ge), \
         `latin` (Latein/L), `math` (Mathe/Mathematik/M), `music` (Musik/Mu), `pe` (Sport/Sp), \
         `philosophy` (Philosophie/Pl), `physics` (Physik/Ph), `politics` (Politik/Pw/PoWi), \
         `religion` (Religion/Rel/KR/ER), `theater` (Theater/DS), `elective` (WPU/WP), \
         `spanish` (Spanisch/S/Spa), `italian` (Italienisch/Ita), `russian` (Russisch/R/Ru), `turkish` (Türkisch/Tü), \
         `science` (Naturwissenschaften/NaWi, grades 5–6), `social_studies` (Gesellschaftswissenschaften/GeWi, grades 5–6)."
    );
    let _ = writeln!(
        out,
        "- CUSTOM SUBJECTS: If a subject is NOT one of the 28 built-in keys above (e.g. Sozialwissenschaften, Pädagogik, Psychologie, Wirtschaft, Technik, Niederländisch, Literatur, Projektkurs), set `name` to the clean, full, properly capitalized subject name in the timetable's language — expand cryptic abbreviations where clear (e.g. 'SW'/'Sowi' -> 'Sozialwissenschaften', 'Pä'/'EW' -> 'Pädagogik', 'Psy' -> 'Psychologie')."
    );

    match group_type {
        GroupType::Regular => {
            let _ = writeln!(
                out,
                "- Group type is REGULAR (a single class that attends its lessons together, no course system). Allowed subject `category` values: `core` (whole class attends together), `elective` (students choose one parallel track/course, e.g. Religion Ev/Kath, 2nd foreign language, WPU), `extra` (optional club/AG)."
            );
            let _ = writeln!(
                out,
                "- For regular groups, leave `courses: []` on normal whole-class subjects. Only define `courses` (with `course_type: null` and keys `new_c0`, `new_c1`, ...) when the timetable clearly shows parallel tracks or choices under the same subject (e.g. 'Ev' / 'Kath' under `religion`, or different WPU choices under `elective`)."
            );
        }
        GroupType::Abitur => {
            let _ = writeln!(
                out,
                "- Group type is ABITUR (upper secondary year group). Allowed subject `category` values: `mandatory` (core subjects), `optional` (elective subjects), `zk` (Zusatzkurs)."
            );
            let _ = writeln!(
                out,
                "- For Abitur groups, whenever the timetable identifies distinct courses for a subject (such as GK1, LK2, teacher initials/names, or course codes), define each distinct course under that subject's `courses` (or in `new_courses` for existing subjects) with keys `new_c0`, `new_c1`, ... and `course_type`: `lk` (Leistungskurs), `gk` (Grundkurs), or `zk` (Zusatzkurs)."
            );
            let _ = writeln!(
                out,
                "- COURSE NAMES WITHOUT DUPLICATING TYPE OR SUBJECT: The app automatically displays `course_type` alongside each course name. NEVER include the course type (`GK`, `LK`, `ZK`, `Grundkurs`, `Leistungskurs`, `Zusatzkurs`) or the subject name inside `name` when `course_type` is already set. Examples: 'Herr Müller GK' -> `name: \"Herr Müller\"`, `course_type: \"gk\"` (NOT \"Herr Müller GK\"); 'Schmidt (LK)' -> `name: \"Schmidt\"`, `course_type: \"lk\"`; 'M-GK2' or 'GK2' -> `name: \"2\"`, `course_type: \"gk\"` (NOT \"GK2\"). If the timetable only shows the type with no teacher or number (e.g. just 'LK'), use `name: \"1\"` with `course_type: \"lk\"`."
            );
        }
    }

    if dalton_enabled {
        let _ = writeln!(
            out,
            "- Dalton is ENABLED: for Dalton / Flex / self-study Dalton periods, do NOT create a subject named 'dalton' — instead set `is_dalton: true` on the lesson and leave `subject_key` and `course_key` null."
        );
    } else {
        let _ = writeln!(
            out,
            "- Dalton is DISABLED: always set `is_dalton: false` on lessons and subjects."
        );
    }

    let _ = writeln!(
        out,
        "\n## 2. Daily Schedule Configuration (`schedule_config`)"
    );
    let _ = writeln!(
        out,
        "- Inspect the time column / period headers carefully! Set a field ONLY if it is visibly shown or directly calculable from the image; otherwise set it to `null` (so defaults apply: start_time={}, lesson_duration_mins={}, total_slots={}).",
        current_config.start_time, current_config.lesson_duration_mins, current_config.total_slots
    );
    let _ = writeln!(
        out,
        "- `start_time`: 24-hour `HH:MM` start time of period 1 (e.g. '07:50', '08:00'), or null if no clock times are shown."
    );
    let _ = writeln!(
        out,
        "- `lesson_duration_mins`: length of a single period in minutes (10–120, commonly 45, 60, or 90), calculated from period start/end times, or null if no clock times are shown. If the grid numbers 45-minute periods (1, 2, 3, ...) and double lessons span two periods, `lesson_duration_mins` is 45 and double lessons have `duration: 2`. If the grid numbers 60- or 90-minute blocks (1, 2, 3, ...), `lesson_duration_mins` is 60 or 90 and each block has `duration: 1`."
    );
    let _ = writeln!(
        out,
        "- `total_slots`: maximum number of periods per day shown on the timetable grid (1–{MAX_SLOT}), or null if unclear."
    );
    let _ = writeln!(
        out,
        "- `breaks`: array of `{{ after_slot, duration_mins }}` for every gap between the end of period `k` and the start of period `k+1` (e.g. a 20-minute recess after period 2, a 5-minute passing gap, or a 45-minute lunch break after period 6). Include EVERY gap > 0 minutes so computed period start times match the printed times. Set to `null` if clock times / break durations are not shown."
    );
    let _ = writeln!(
        out,
        "- `day_breaks`: set to `null` unless specific weekdays (1=Mon..7=Sun) visibly have different breaks than the standard schedule."
    );

    let _ = writeln!(out, "\n## 3. Lessons");
    let _ = writeln!(
        out,
        "- `day`: 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday, 7 = Sunday."
    );
    let _ = writeln!(out, "- `slot`: 1-based starting period (1 to {MAX_SLOT}).");
    let _ = writeln!(
        out,
        "- `duration`: consecutive periods spanned by the lesson (e.g. a double lesson in periods 1 and 2 is `slot: 1, duration: 2`). Merge adjacent identical cells of the same subject, course, and room within the same block into one multi-period lesson."
    );
    let _ = writeln!(
        out,
        "- `room`: room identifier if shown (e.g. 'A101', 'R204', 'TH1'), else null."
    );
    let _ = writeln!(
        out,
        "- `subject_key`: existing `s0`.. or newly created `new_s0`.. (null only for Dalton lessons)."
    );
    let _ = writeln!(
        out,
        "- `course_key`: existing `c0`.. or newly created `new_c0`.. when applicable, else null."
    );
    let _ = writeln!(
        out,
        "- `subject_label`: the raw subject text visible in the timetable cell."
    );
    let _ = writeln!(
        out,
        "- `ab_week`: null for a lesson of every week, as in most timetables. Some schools alternate between two weeks (A/B, 1/2, odd/even such as 'gerade/ungerade', 'semaine A/B') and mark lessons that take place in only one of them: set 'A' for the first of the two (A, 1, odd) and 'B' for the other. Lessons sharing a cell because they take turns are separate entries with the same `day` and `slot`. Only marks for weeks count; the same letters can also belong to a room, course, or class name. If the image shows a separate grid for each week, a lesson that is the same in both is one entry with null."
    );

    let _ = writeln!(out, "\n## Existing Group Subjects and Courses");
    if subjects.is_empty() {
        let _ = writeln!(
            out,
            "(none configured yet — define all visible subjects under `subjects`)"
        );
    } else {
        let mut course_counter = 0usize;
        for (i, subject) in subjects.iter().enumerate() {
            let _ = write!(
                out,
                "- subject_key=s{i} name={:?} category={:?}",
                subject.name, subject.category
            );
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
    let break_schema = serde_json::json!({
        "type": "object",
        "properties": {
            "after_slot": { "type": "integer", "minimum": 1, "maximum": 14 },
            "duration_mins": { "type": "integer", "minimum": 1, "maximum": 180 }
        },
        "required": ["after_slot", "duration_mins"]
    });

    serde_json::json!({
        "type": "object",
        "properties": {
            "subjects": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "key": { "type": "string" },
                        "name": { "type": "string" },
                        "category": { "type": ["string", "null"] },
                        "is_dalton": { "type": "boolean" },
                        "courses": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "key": { "type": "string" },
                                    "name": { "type": "string" },
                                    "course_type": { "type": ["string", "null"] }
                                },
                                "required": ["key", "name"]
                            }
                        }
                    },
                    "required": ["key", "name", "courses"]
                }
            },
            "new_courses": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "key": { "type": "string" },
                        "subject_key": { "type": "string" },
                        "name": { "type": "string" },
                        "course_type": { "type": ["string", "null"] }
                    },
                    "required": ["key", "subject_key", "name"]
                }
            },
            "schedule_config": {
                "type": ["object", "null"],
                "properties": {
                    "start_time": { "type": ["string", "null"] },
                    "lesson_duration_mins": { "type": ["integer", "null"], "minimum": 10, "maximum": 120 },
                    "total_slots": { "type": ["integer", "null"], "minimum": 1, "maximum": 15 },
                    "breaks": {
                        "type": ["array", "null"],
                        "items": break_schema
                    },
                    "day_breaks": {
                        "type": ["array", "null"],
                        "items": {
                            "type": "object",
                            "properties": {
                                "day": { "type": "integer", "minimum": 1, "maximum": 7 },
                                "breaks": {
                                    "type": "array",
                                    "items": break_schema
                                }
                            },
                            "required": ["day", "breaks"]
                        }
                    }
                }
            },
            "lessons": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "day": { "type": "integer", "minimum": 1, "maximum": 7 },
                        "slot": { "type": "integer", "minimum": 1, "maximum": 15 },
                        "duration": { "type": "integer", "minimum": 1, "maximum": 15 },
                        "room": { "type": ["string", "null"] },
                        "subject_key": { "type": ["string", "null"] },
                        "course_key": { "type": ["string", "null"] },
                        "subject_label": { "type": ["string", "null"] },
                        "is_dalton": { "type": "boolean" },
                        "ab_week": { "type": ["string", "null"] }
                    },
                    "required": ["day", "slot", "duration", "is_dalton"]
                }
            }
        },
        "required": ["subjects", "lessons"]
    })
}

fn clean_display_name(raw: &str, max_chars: usize) -> Option<DisplayName> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(max_chars)
        .collect();
    DisplayName::parse(&cleaned, max_chars, "name").ok()
}

/// Cleans a planned course name and strips a redundant course-type label when
/// `course_type` already records it, unless the unstripped name matches an
/// existing course on the subject.
fn normalize_planned_course_name(
    raw_name: &str,
    course_type: Option<CourseType>,
    existing_courses: &HashSet<String>,
) -> Option<DisplayName> {
    let raw_display = clean_display_name(raw_name, COURSE_NAME_MAX_CHARS)?;
    if existing_courses.contains(&raw_display.as_str().to_lowercase()) {
        return Some(raw_display);
    }
    let stripped = strip_redundant_course_type(raw_display.as_str(), course_type);
    clean_display_name(&stripped, COURSE_NAME_MAX_CHARS).or(Some(raw_display))
}

/// Strips the course type label (e.g. `GK`, `Grundkurs`, `(GK)`) from a course
/// name when the course already carries that `course_type`, so the UI does not
/// render duplicates like `Müller GK (GK)`. Returns the original trimmed name
/// if stripping would leave nothing.
fn strip_redundant_course_type(name: &str, course_type: Option<CourseType>) -> String {
    let trimmed = name.trim();
    let Some(ct) = course_type else {
        return trimmed.to_owned();
    };

    let (abbr, full) = match ct {
        CourseType::Gk => ("gk", "grundkurs"),
        CourseType::Lk => ("lk", "leistungskurs"),
        CourseType::Zk => ("zk", "zusatzkurs"),
    };

    let is_type_word = |token: &str| {
        let lower = token
            .trim_matches(|c: char| {
                matches!(c, '(' | ')' | '[' | ']' | ',' | ';' | ':' | '-' | '–' | '/')
            })
            .to_ascii_lowercase();
        lower == abbr || lower == full
    };

    let mut parts: Vec<String> = Vec::new();
    for raw_token in trimmed.split_whitespace() {
        if is_type_word(raw_token) {
            continue;
        }
        let unbracketed = raw_token.trim_matches(|c: char| matches!(c, '(' | ')' | '[' | ']'));
        let lower = unbracketed.to_ascii_lowercase();
        if let Some(rest) = lower.strip_prefix(abbr)
            && !rest.is_empty()
            && rest.chars().all(|c| c.is_ascii_digit())
        {
            parts.push(rest.to_owned());
            continue;
        }

        let mut stripped_affix: Option<&str> = None;
        for sep in ['-', '–', '/'] {
            if let Some((head, tail)) = raw_token.rsplit_once(sep)
                && !head.is_empty()
                && is_type_word(tail)
            {
                stripped_affix = Some(head);
                break;
            }
            if let Some((head, tail)) = raw_token.split_once(sep)
                && !tail.is_empty()
                && is_type_word(head)
            {
                stripped_affix = Some(tail);
                break;
            }
        }
        if let Some(kept) = stripped_affix {
            parts.push(kept.to_owned());
        } else {
            parts.push(raw_token.to_owned());
        }
    }

    let is_sep = |p: &String| {
        p.chars()
            .all(|c| matches!(c, '-' | '–' | '/' | ':' | ',' | '|'))
    };
    while parts.first().is_some_and(is_sep) {
        parts.remove(0);
    }
    while parts.last().is_some_and(is_sep) {
        parts.pop();
    }

    let joined = parts.join(" ");
    let mut cleaned = joined
        .trim_matches(|c: char| c.is_whitespace() || matches!(c, '-' | '–' | '/' | ':' | ','))
        .trim();
    if cleaned.starts_with('(') && !cleaned.contains(')') {
        cleaned = cleaned.trim_start_matches('(').trim();
    }
    if cleaned.ends_with(')') && !cleaned.contains('(') {
        cleaned = cleaned.trim_end_matches(')').trim();
    }

    if cleaned.is_empty() {
        trimmed.to_owned()
    } else {
        cleaned.to_owned()
    }
}

fn subject_dedup_key(name: &str) -> String {
    let trimmed = name.trim();
    if let Some(key) = built_in_subject_key(trimmed) {
        return key.to_owned();
    }
    trimmed.to_lowercase()
}

/// Maps any built-in subject name or common timetable abbreviation to its
/// canonical built-in key; keeps unknown names cleaned up for custom subjects.
fn canonicalize_subject_name(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if normalize_token(trimmed) == "dalton" {
        return Some("dalton".to_owned());
    }
    if let Some(key) = built_in_subject_key(trimmed) {
        return Some(key.to_owned());
    }
    let normalized = normalize_token(trimmed);
    if let Some(&key) = canonical_subject_keys(&normalized).first() {
        return Some(key.to_owned());
    }
    Some(trimmed.to_owned())
}

fn resolve_planned_category(
    group_type: GroupType,
    raw: Option<&str>,
    has_multiple_courses: bool,
) -> SubjectCategory {
    let parsed = raw
        .map(|s| s.trim().to_ascii_lowercase())
        .and_then(|s| match s.as_str() {
            "core" => Some(SubjectCategory::Core),
            "elective" => Some(SubjectCategory::Elective),
            "extra" => Some(SubjectCategory::Extra),
            "mandatory" => Some(SubjectCategory::Mandatory),
            "optional" => Some(SubjectCategory::Optional),
            "zk" => Some(SubjectCategory::Zk),
            _ => None,
        });

    if let Some(cat) = parsed
        && group_type.allows_category(cat)
    {
        return cat;
    }

    if group_type == GroupType::Regular && has_multiple_courses {
        return SubjectCategory::Elective;
    }
    group_type.default_category()
}

fn resolve_planned_course_type(
    group_type: GroupType,
    category: SubjectCategory,
    raw: &Option<String>,
) -> Option<CourseType> {
    let requested = raw
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .and_then(|s| match s.as_str() {
            "gk" => Some(CourseType::Gk),
            "lk" => Some(CourseType::Lk),
            "zk" => Some(CourseType::Zk),
            _ => None,
        });

    resolve_course_type(group_type, category, requested)
        .or_else(|_| resolve_course_type(group_type, category, None))
        .ok()
        .flatten()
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
) -> Option<&'a CourseDto> {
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
    if let Some(built_in) = built_in_subject_key(text)
        && let Some(s) = subjects.iter().find(|s| s.name == built_in)
    {
        return Some(s);
    }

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
        "if" | "inf" | "info" | "informatik" | "cs" | "computerscience" | "computer_science" => {
            &["cs"]
        }
        "f" | "fr" | "franz" | "französisch" | "franzoesisch" => &["french"],
        "l" | "la" | "lat" | "latein" => &["latin"],
        "rel" | "reli" | "religion" | "kr" | "er" | "ev" | "kath" | "evr" | "kathr" => {
            &["religion"]
        }
        "eth" | "ethik" => &["ethics"],
        "pl" | "phi" | "phil" | "philosophie" => &["philosophy"],
        "pw" | "pol" | "politik" | "powi" | "pgw" => &["politics"],
        "ds" | "dg" | "theater" | "darstellendesspiel" => &["theater"],
        "kl" | "klst" | "klassenstunde" | "klassenlehrerstunde" | "homeroom" => &["homeroom"],
        "wpu" | "wp" | "wahlpflicht" | "wahlpflichtunterricht" => &["elective"],
        "s" | "spa" | "span" | "spanisch" => &["spanish"],
        "ita" | "ital" | "italienisch" => &["italian"],
        "ru" | "rus" | "russ" | "russisch" => &["russian"],
        "tü" | "tue" | "tür" | "türk" | "türkisch" | "tuerkisch" => &["turkish"],
        "nw" | "nawi" | "naturwissenschaften" => &["science"],
        "gw" | "gewi" | "gesellschaftswissenschaften" => &["social_studies"],
        _ => &[],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plans_new_subjects_and_courses_while_deduplicating_existing() {
        let math_id = Uuid::from_u128(10);
        let existing = vec![SubjectDto {
            id: math_id,
            name: "math".to_owned(),
            category: SubjectCategory::Mandatory,
            is_dalton: false,
            courses: vec![CourseDto {
                id: Uuid::from_u128(11),
                name: "LK1".to_owned(),
                course_type: Some(CourseType::Lk),
            }],
        }];

        let raw = RawScheduleImport {
            subjects: vec![
                // Duplicate of existing `math` by German name, with a new course
                RawSubject {
                    key: "new_s0".to_owned(),
                    name: "Mathematik".to_owned(),
                    category: Some("mandatory".to_owned()),
                    is_dalton: false,
                    courses: vec![
                        RawCourse {
                            key: "new_c0".to_owned(),
                            name: "LK1".to_owned(), // already exists
                            course_type: Some("lk".to_owned()),
                        },
                        RawCourse {
                            key: "new_c1".to_owned(),
                            name: "GK2".to_owned(), // new course on existing subject
                            course_type: Some("gk".to_owned()),
                        },
                    ],
                },
                // New built-in subject via abbreviation
                RawSubject {
                    key: "new_s1".to_owned(),
                    name: "Informatik".to_owned(),
                    category: Some("optional".to_owned()),
                    is_dalton: false,
                    courses: vec![RawCourse {
                        key: "new_c2".to_owned(),
                        name: "GK1".to_owned(),
                        course_type: Some("gk".to_owned()),
                    }],
                },
                // Custom subject not in built-in list
                RawSubject {
                    key: "new_s2".to_owned(),
                    name: "Sozialwissenschaften".to_owned(),
                    category: Some("zk".to_owned()),
                    is_dalton: false,
                    courses: vec![RawCourse {
                        key: "new_c3".to_owned(),
                        name: "ZK1".to_owned(),
                        course_type: Some("zk".to_owned()),
                    }],
                },
                // Dalton pseudo-subject must not create a subject row
                RawSubject {
                    key: "new_s3".to_owned(),
                    name: "Dalton".to_owned(),
                    category: None,
                    is_dalton: false,
                    courses: vec![],
                },
            ],
            new_courses: vec![],
            schedule_config: None,
            lessons: vec![],
            total_slots: None,
        };

        let plan = plan_provisioning(&raw, GroupType::Abitur, true, &existing);

        assert_eq!(plan.new_subjects.len(), 2);
        assert_eq!(plan.new_subjects[0].name.as_str(), "cs");
        assert_eq!(plan.new_subjects[0].category, SubjectCategory::Optional);
        assert_eq!(plan.new_subjects[0].courses.len(), 1);
        assert_eq!(
            plan.new_subjects[0].courses[0].course_type,
            Some(CourseType::Gk)
        );

        assert_eq!(plan.new_subjects[1].name.as_str(), "Sozialwissenschaften");
        assert_eq!(plan.new_subjects[1].category, SubjectCategory::Zk);
        assert_eq!(
            plan.new_subjects[1].courses[0].course_type,
            Some(CourseType::Zk)
        );

        assert_eq!(plan.courses_for_existing.len(), 1);
        assert_eq!(plan.courses_for_existing[0].subject_id, math_id);
        assert_eq!(plan.courses_for_existing[0].name.as_str(), "2");
        assert!(plan.dalton_subject_keys.contains("new_s3"));
    }

    #[test]
    fn strips_redundant_course_type_from_course_names() {
        assert_eq!(
            strip_redundant_course_type("Müller GK", Some(CourseType::Gk)),
            "Müller"
        );
        assert_eq!(
            strip_redundant_course_type("Herr Müller (GK)", Some(CourseType::Gk)),
            "Herr Müller"
        );
        assert_eq!(
            strip_redundant_course_type("GK Müller", Some(CourseType::Gk)),
            "Müller"
        );
        assert_eq!(
            strip_redundant_course_type("Müller - Grundkurs", Some(CourseType::Gk)),
            "Müller"
        );
        assert_eq!(
            strip_redundant_course_type("Schmidt-LK", Some(CourseType::Lk)),
            "Schmidt"
        );
        assert_eq!(
            strip_redundant_course_type("GK2", Some(CourseType::Gk)),
            "2"
        );
        assert_eq!(
            strip_redundant_course_type("LK 1", Some(CourseType::Lk)),
            "1"
        );
        assert_eq!(
            strip_redundant_course_type("(GK 1)", Some(CourseType::Gk)),
            "1"
        );
        // Never corrupt words that happen to contain the letters `lk`/`gk`/`zk`.
        assert_eq!(
            strip_redundant_course_type("Schalk", Some(CourseType::Lk)),
            "Schalk"
        );
        // Never strip a different course type or return an empty string.
        assert_eq!(
            strip_redundant_course_type("Müller LK", Some(CourseType::Gk)),
            "Müller LK"
        );
        assert_eq!(
            strip_redundant_course_type("GK", Some(CourseType::Gk)),
            "GK"
        );
        assert_eq!(strip_redundant_course_type("Müller GK", None), "Müller GK");
    }

    #[test]
    fn resolves_schedule_config_from_image_or_falls_back_to_defaults() {
        let default_cfg = ScheduleConfigDto::default();

        // Deciphered full config
        let raw_cfg = RawScheduleConfig {
            start_time: Some("7:50".to_owned()),
            lesson_duration_mins: Some(45),
            total_slots: Some(6),
            breaks: Some(vec![
                RawBreak {
                    after_slot: 2,
                    duration_mins: 20,
                },
                RawBreak {
                    after_slot: 4,
                    duration_mins: 15,
                },
                // Out of range after_slot >= total_slots is dropped
                RawBreak {
                    after_slot: 6,
                    duration_mins: 30,
                },
            ]),
            day_breaks: None,
        };
        let (cfg, detected) = resolve_schedule_config(Some(&raw_cfg), None, 6, &default_cfg);
        assert_eq!(cfg.start_time, "07:50");
        assert_eq!(cfg.lesson_duration_mins, 45);
        assert_eq!(cfg.total_slots, 6);
        assert_eq!(cfg.breaks.get(&2), Some(&20));
        assert_eq!(cfg.breaks.get(&4), Some(&15));
        assert_eq!(cfg.breaks.get(&6), None);
        assert!(detected.start_time);
        assert!(detected.lesson_duration_mins);
        assert!(detected.total_slots);
        assert!(detected.breaks);

        // Nothing decipherable -> keeps defaults, expands slots only if lessons need it
        let (fallback, fallback_detected) = resolve_schedule_config(None, None, 9, &default_cfg);
        assert_eq!(fallback.start_time, "08:00");
        assert_eq!(fallback.lesson_duration_mins, 45);
        assert_eq!(fallback.total_slots, 9);
        assert!(fallback.breaks.is_empty());
        assert!(!fallback_detected.start_time);
        assert!(!fallback_detected.lesson_duration_mins);
        assert!(fallback_detected.total_slots);
        assert!(!fallback_detected.breaks);
    }

    #[test]
    fn finalizes_lessons_against_newly_created_subjects_and_courses() {
        let cs_id = Uuid::from_u128(100);
        let course_id = Uuid::from_u128(101);
        let raw = RawScheduleImport {
            subjects: vec![RawSubject {
                key: "new_s0".to_owned(),
                name: "cs".to_owned(),
                category: Some("mandatory".to_owned()),
                is_dalton: false,
                courses: vec![RawCourse {
                    key: "new_c0".to_owned(),
                    name: "LK1".to_owned(),
                    course_type: Some("lk".to_owned()),
                }],
            }],
            new_courses: vec![],
            schedule_config: Some(RawScheduleConfig {
                start_time: Some("08:00".to_owned()),
                lesson_duration_mins: Some(45),
                total_slots: Some(8),
                breaks: Some(vec![RawBreak {
                    after_slot: 2,
                    duration_mins: 20,
                }]),
                day_breaks: None,
            }),
            lessons: vec![
                RawLesson {
                    day: 1,
                    slot: 1,
                    duration: 2,
                    room: Some(" C12 ".to_owned()),
                    subject_key: Some("new_s0".to_owned()),
                    course_key: Some("new_c0".to_owned()),
                    subject_label: Some("IF LK1".to_owned()),
                    is_dalton: false,
                    ab_week: None,
                },
                RawLesson {
                    day: 2,
                    slot: 3,
                    duration: 1,
                    room: None,
                    subject_key: None,
                    course_key: None,
                    subject_label: Some("Dalton".to_owned()),
                    is_dalton: false,
                    ab_week: Some("B".to_owned()),
                },
            ],
            total_slots: None,
        };

        let plan = plan_provisioning(&raw, GroupType::Abitur, true, &[]);
        let created = vec![SubjectDto {
            id: cs_id,
            name: "cs".to_owned(),
            category: SubjectCategory::Mandatory,
            is_dalton: false,
            courses: vec![CourseDto {
                id: course_id,
                name: "1".to_owned(),
                course_type: Some(CourseType::Lk),
            }],
        }];

        let result = finalize(
            raw,
            true,
            &ScheduleConfigDto::default(),
            &[],
            &created,
            &plan,
            ProvisionedOutcome {
                created_subjects: vec!["cs".to_owned()],
                created_courses: 1,
            },
        );

        assert_eq!(result.lessons.len(), 2);
        assert_eq!(result.lessons[0].subject_id, Some(cs_id));
        assert_eq!(result.lessons[0].course_id, Some(course_id));
        assert_eq!(result.lessons[0].room.as_deref(), Some("C12"));
        assert_eq!(result.lessons[0].ab_week, None);
        assert!(result.lessons[1].is_dalton);
        assert_eq!(result.lessons[1].ab_week, Some(AbWeek::B));
        assert_eq!(result.created_subjects, vec!["cs"]);
        assert_eq!(result.created_courses, 1);
        assert_eq!(result.schedule_config.breaks.get(&2), Some(&20));
    }

    #[test]
    fn a_lesson_read_for_both_weeks_is_one_of_every_week() {
        let lesson = |subject: u128, room: &str, ab_week| ImportedLessonDto {
            day: 1,
            slot: 3,
            duration: 1,
            room: Some(room.to_owned()),
            subject_id: Some(Uuid::from_u128(subject)),
            subject_name: None,
            course_id: None,
            course_name: None,
            is_dalton: false,
            ab_week,
        };
        let added = |read: Vec<ImportedLessonDto>| -> Vec<Option<AbWeek>> {
            let mut lessons = Vec::new();
            for lesson in read {
                add_lesson(&mut lessons, lesson);
            }
            lessons.iter().map(|lesson| lesson.ab_week).collect()
        };
        let (a, b) = (Some(AbWeek::A), Some(AbWeek::B));

        assert_eq!(added(vec![lesson(1, "N1", a), lesson(1, "N1", b)]), [None]);
        assert_eq!(added(vec![lesson(1, "N1", a), lesson(1, "N1", a)]), [a]);
        assert_eq!(
            added(vec![lesson(1, "N1", None), lesson(1, "N2", b)]),
            [None]
        );
        // In another room or another subject, they really take turns.
        assert_eq!(added(vec![lesson(1, "N1", a), lesson(1, "N2", b)]), [a, b]);
        assert_eq!(added(vec![lesson(1, "N1", a), lesson(2, "N1", b)]), [a, b]);
    }
}
