//! Reads a timetable off a picture with `gemini-helium` at `low` thinking. The
//! model first copies the periods and lessons, line by line, and then says what
//! the codes in them stand for. Times, slots and new subjects and courses are
//! worked out from that here, so the model never has to calculate.

use super::{
    dto::{
        CourseDto, DetectedScheduleConfigDto, ImportedLessonDto, ImportedScheduleDto, SubjectDto,
    },
    timetable::{LESSON_MINS, MAX_BREAK_MINS, MAX_LESSONS, MAX_PERIODS, MAX_ROOM_CHARS},
};
use crate::{
    agents::subject_names::built_in_subject_key,
    assets::image::NormalizedImage,
    common::{
        gemini::{Gemini, InputContent},
        group_type::{CourseType, GroupType, SubjectCategory, resolve_course_type},
        names::{COURSE_NAME_MAX_CHARS, DisplayName, SUBJECT_NAME_MAX_CHARS},
        school_rules::CourseLevels,
        school_week::{AbWeek, is_weekday},
    },
    error::{AppError, AppResult},
    group::{
        admin::service::GroupAdminService,
        dto::{ScheduleConfigDto, ShortDayTimesDto},
    },
};
use chrono::{NaiveTime, Timelike};
use serde::Deserialize;
use std::collections::{BTreeMap, BTreeSet, HashSet};
use uuid::Uuid;

const MAX_NEW_SUBJECTS: usize = 40;
const MAX_NEW_COURSES_PER_SUBJECT: usize = 30;
const DALTON: &str = "dalton";

const READING_RULES: &str = r#"You turn a picture of a school timetable into data for a school app. It can be a photo, a scan or a screenshot of a printed plan, a handwritten plan or a timetable app. A whole class relies on the result, so it has to say what the picture says: no lesson missing, none made up. If the picture shows no timetable, leave every list empty.

# Reading the picture
- Weekdays are on one side of the grid and periods on the other, either way round. Five columns without names are Monday to Friday.
- A lesson lasts as long as its box is big, even if its text stands in only one of the periods. Follow the lines of the grid, not the position of the text.
- Breaks, lunch and free time are not lessons, even where they have a box of their own.
- Tell from the whole plan which text is the subject, the teacher, the room and the class; every school orders them differently. Names of classes and years (7b, 10A, Q1) and footnote numbers are none of the first three.
- A plan has one abbreviation for each subject, so the others tell what an unclear one means. Where Ek is Erdkunde, Ge is Geschichte; Sp beside SM and SW for sport is Spanisch; a gym speaks for sport.
- Notes or a numbered legend beside the grid belong to it: they give full names, rooms and weeks for what is short or cut off in a cell.
- Printed plans cut off text that does not fit, often without a sign. If most rooms look like A206 and some like A10 or A-1, those have lost their end and name no real room. Take the whole text from another lesson of the same course, but only if it begins the same (A108, not A306), or from the legend. Otherwise end it with "…" (A10…).
- Leave a lesson out if its subject cannot be read ("...", covered, blurred). Never guess one.
- Timetable apps show one particular week. A cancelled lesson (struck through, crossed out, grey) still belongs to the timetable, and a substituted one counts as the usual lesson. Ignore events, trips and holidays."#;

const ANSWER_RULES: &str = r#"# Answer
A JSON object with these three lists, in this order.

## periods
Every period of the grid in order, without breaks, as `number | start | end`: the number as printed (0 too; count from 1 if there are none) and the times as 24-hour HH:MM, left empty where the picture shows none. If it shows only starts, work out the ends: all lessons are equally long, mostly 45 minutes. For example "1 | 08:00 | 08:45".

## lessons
Every lesson, going through the grid day by day, as `day | periods | code | room | week`:
- day: 1 for Monday to 7 for Sunday.
- periods: the printed number, or first and last such as 1-2. The same lesson in neighbouring periods is one entry.
- code: the subject as printed, plus the teacher or number if that is what tells courses apart. The same course always has the same code.
- room: empty if there is none. Never one that is cut off without completing it or ending it with "…".
- week: empty for a lesson of every week, as nearly all are. Where a plan alternates between two weeks, A for lessons of only the first (A, 1, odd, ungerade, impaire) and B for lessons of only the second. Lessons that take turns in one cell are separate entries. If there is a grid for each week, a lesson that is in both is one entry without a week.
For example "1 | 1-2 | M | A104" or "3 | 5 | Sp | | B".

## subjects
What the codes stand for: every subject once, with `name`, `category`, `code` and `courses`. The lessons of a subject without courses use its `code`. In a subject with courses `code` is null, and every course is `code | name | type`.
- name: one of these keys where the plan means that subject: art, biology, chemistry, cs (Informatik), elective (WPU, WPF, Wahlpflicht), english, enrichment, ethics, french, geography (Erdkunde), german, history, homeroom (Klassenstunde, Klassenrat), italian, latin, math, music, pe (Sport), philosophy, physics, politics (Politik, PW, PoWi), religion, russian, science (NaWi), social_studies (GeWi), spanish, theater (Darstellendes Spiel), turkish.
- Any other subject keeps the name the school gives it, written out in the language of the plan: SoWi is "Sozialwissenschaften", Päd "Pädagogik", GSP "Geschichte und Politische Bildung".
- Abbreviations are short for words in the language of the plan. In a German one Spanisch is Spa, Sn or S, so es is some other subject. If you are not sure what an abbreviation stands for, use it as printed, for subjects and courses alike."#;

const DALTON_RULE: &str = r#"
- Dalton, Flex and self-study periods are a subject named "dalton" without courses."#;

/// Members of a class only pick among the courses of one subject, so what runs
/// side by side has to become that. Without courses, everyone would see all.
const SCHOOL_CLASS_RULES: &str = r#"# This group is one school class
- category `core`: the whole class has the lesson together. No courses, and the teacher does not matter.
- category `elective`: groups of the class that are taught at the same time. Every student attends exactly one of them, and the app can only ask which if they are courses of ONE subject. So what stands side by side in one cell becomes one subject with a course each:
  - Religion, Ethik and Philosophie at the same time: subject `religion` with courses such as "Evangelisch", "Katholisch", "Ethik".
  - Latein, Französisch and Spanisch at the same time: a subject "2. Fremdsprache" with a course for each language.
  - Wahlpflicht or differentiation choices: subject `elective` with a course for each choice.
  - One subject in groups, such as maths in levels or sport for girls and boys: that subject with a course for each group, named after what tells them apart.
  Languages, religions and electives that a cell names in one breath ("Frz. / Rus.", "Religion / Ethik") are such a choice as well: one lesson and one course for each.
- category `extra`: voluntary, or only for some students (AG, choir, Förderunterricht, DaZ, LRS). A student attends it or not, so it needs at least one course, named after what it is.
- Two teachers for the same lesson in the same room are one lesson.
- Courses have no type: "Rev | Evangelisch"."#;

/// `mandatory` is kept to what really everyone takes: members cannot finish
/// choosing their courses without one of every mandatory subject.
const YEAR_GROUP_RULES: &str = r#"# This group is a whole year of the upper secondary level
Every student puts their own timetable together from courses, so every line of a cell is a course. Every subject has at least one, also if it is the only one, since a lesson without a course would be everybody's.
- name: what tells the course apart from the others of its subject and type: the teacher as printed, or the printed number if no teacher is shown. Two courses of one teacher that the plan prints differently get what differs added: CH-GK1 KS and CH-GK2 KS are "KS 1" and "KS 2". Two that it prints the same stay one here, since the app tells them apart. Never repeat the subject or the type in it.
- type: `lk` (Leistungskurs), `gk` (Grundkurs) or `zk` (Zusatzkurs). It can be written out (LK1, L1, M-GK2) or hidden in the spelling: many schools write Leistungskurse in capitals and Grundkurse in small letters (E / e, BI1 / bi1). A z added to the subject (GZ1, de-z) stands for Zusatzkurs. Leistungskurse take place about five periods a week, Grundkurse two to four. If nothing tells, `gk`. For example "E KS | KS | lk".
- Names that differ only because one is cut off (SH and SHR) are one course, named in full (SHR).
- category `mandatory`: only what every single student has to take, which is german, math and pe. Nobody can finish choosing courses without one course of every mandatory subject.
- category `optional`: every other subject, also if many take it.
- category `zk`: Zusatzkurse. They are a subject of their own, such as "Geschichte Zusatzkurs", since a subject of another category has no `zk` courses."#;

/// For the states that call the levels something else than the rules above do.
const fn level_names_rule(levels: CourseLevels) -> &'static str {
    match levels {
        CourseLevels::Kurs => "",
        CourseLevels::Fach => {
            r#"
- This school calls the types differently: `lk` is a Leistungsfach (LF, L), `gk` a Basisfach (BF, B)."#
        }
        CourseLevels::Anforderungsniveau => {
            r#"
- This school calls the types differently: `lk` is erhöhtes Anforderungsniveau (eA, eAN), `gk` grundlegendes Anforderungsniveau (gA, gAN)."#
        }
    }
}

/// The model's answer. Periods, lessons and courses are lines with a `|`
/// between their parts: as objects they took three times the tokens, and the
/// member waited accordingly longer.
#[derive(Debug, Deserialize)]
pub struct RawScheduleImport {
    #[serde(default)]
    periods: Vec<String>,
    #[serde(default)]
    lessons: Vec<String>,
    #[serde(default)]
    subjects: Vec<RawSubject>,
}

#[derive(Debug, Deserialize)]
struct RawSubject {
    name: String,
    #[serde(default)]
    category: Option<String>,
    /// What the lessons of the subject go by, unless its courses have codes.
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    courses: Vec<String>,
}

/// The parts of a line, empty where it ends early.
fn parts<const N: usize>(line: &str) -> [&str; N] {
    let mut parts = line.split('|').map(str::trim);
    std::array::from_fn(|_| parts.next().unwrap_or_default())
}

/// `number | start | end`, the times in minutes since midnight.
#[derive(Debug, Clone, Copy)]
struct ReadPeriod {
    number: i32,
    start: Option<i32>,
    end: Option<i32>,
}

impl ReadPeriod {
    fn from_line(line: &str) -> Option<Self> {
        let [number, start, end] = parts(line);
        Some(Self {
            number: number.parse().ok()?,
            start: parse_time(start),
            end: parse_time(end),
        })
    }
}

/// `day | periods | code | room | week`, the periods by their printed numbers.
#[derive(Debug)]
struct ReadLesson<'a> {
    day: i32,
    first: i32,
    last: i32,
    code: &'a str,
    room: Option<String>,
    ab_week: Option<AbWeek>,
}

impl<'a> ReadLesson<'a> {
    fn takes_place(&self, day: i32, period: i32) -> bool {
        self.day == day && (self.first..=self.last).contains(&period)
    }

    /// The first and last period of what is in `band`. Where two courses follow
    /// each other, they look like one long lesson.
    fn stretches_in(&self, band: &Band) -> Vec<(i32, i32)> {
        let mut stretches: Vec<(i32, i32)> = Vec::new();
        for period in (self.first..=self.last).filter(|period| band.contains(&(self.day, *period)))
        {
            match stretches.last_mut() {
                Some((_, last)) if *last + 1 == period => *last = period,
                _ => stretches.push((period, period)),
            }
        }
        stretches
    }

    fn from_line(line: &'a str) -> Option<Self> {
        let [day, periods, code, room, week] = parts(line);
        let (first, last) = periods.split_once(['-', '–']).unwrap_or((periods, periods));
        let lesson = Self {
            day: day.parse().ok()?,
            first: first.trim().parse().ok()?,
            last: last.trim().parse().ok()?,
            code,
            room: clean_room(room),
            ab_week: parse_ab_week(week),
        };
        let valid = is_weekday(lesson.day)
            && lesson.first >= 0
            && lesson.last >= lesson.first
            && !lesson.code.is_empty();
        valid.then_some(lesson)
    }
}

/// `code | name | type`
#[derive(Debug, Clone)]
struct ReadCourse<'a> {
    code: &'a str,
    name: DisplayName,
    course_type: Option<CourseType>,
    /// When its lessons are, if some of the code's are another course's.
    band: Option<Band>,
}

/// Days and periods that have the same courses side by side.
type Band = BTreeSet<(i32, i32)>;

impl<'a> ReadCourse<'a> {
    fn from_line(line: &'a str, group_type: GroupType, category: SubjectCategory) -> Option<Self> {
        let [code, name, course_type] = parts(line);
        let name = if name.is_empty() { code } else { name };
        Some(Self {
            code,
            name: clean_display_name(name, COURSE_NAME_MAX_CHARS)?,
            course_type: resolve_planned_course_type(group_type, category, course_type),
            band: None,
        })
    }
}

/// A subject (and any courses under it) to create in the group before mapping
/// lessons onto real database IDs.
#[derive(Debug, Clone)]
pub struct PlannedSubject {
    pub name: DisplayName,
    pub category: SubjectCategory,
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

/// All subjects and courses read off the picture that do not exist in the
/// group yet, and what the codes in the lessons stand for once they do.
#[derive(Debug, Default)]
pub struct ProvisioningPlan {
    pub new_subjects: Vec<PlannedSubject>,
    pub courses_for_existing: Vec<PlannedExistingCourse>,
    /// By code. "Frz. / Rus." stands for two courses, a lesson each.
    meanings: BTreeMap<String, Vec<Meaning>>,
}

impl ProvisioningPlan {
    fn explain(&mut self, code: &str, meaning: Meaning) {
        self.meanings
            .entry(code.to_owned())
            .or_default()
            .push(meaning);
    }

    /// Many plans tell E, a Leistungskurs, from e, a Grundkurs, so the case only
    /// goes unnoticed where no code has the right one.
    fn meanings_of(&self, code: &str) -> &[Meaning] {
        self.meanings
            .get(code)
            .or_else(|| {
                let same = |known: &str| known.to_lowercase() == code.to_lowercase();
                self.meanings
                    .iter()
                    .find_map(|(known, meanings)| same(known).then_some(meanings))
            })
            .map_or(&[], Vec::as_slice)
    }
}

/// What a code stands for, by name since the rows may have yet to be created.
#[derive(Debug, Clone)]
enum Meaning {
    Dalton,
    Lesson {
        subject: String,
        course: Option<String>,
        band: Option<Band>,
    },
}

/// Asks the model for the timetable in `image`.
pub async fn extract_raw_from_image(
    gemini: &Gemini,
    image: &NormalizedImage,
    group_type: GroupType,
    levels: CourseLevels,
    dalton_enabled: bool,
    subjects: &[SubjectDto],
) -> AppResult<RawScheduleImport> {
    gemini
        .interact_json(
            vec![
                InputContent::image(&image.bytes, image.encoding.mime_type()),
                InputContent::text(request_text(subjects)),
            ],
            &system_instruction(group_type, levels, dalton_enabled),
            "low",
            response_schema(),
        )
        .await
        .map_err(|err| {
            tracing::warn!("Gemini schedule image import failed: {err}");
            err.into_app_error("Couldn't read the schedule from the image.")
        })
}

fn system_instruction(group_type: GroupType, levels: CourseLevels, dalton_enabled: bool) -> String {
    let (group_rules, level_names) = match group_type {
        GroupType::Regular => (SCHOOL_CLASS_RULES, ""),
        GroupType::Abitur => (YEAR_GROUP_RULES, level_names_rule(levels)),
    };
    let dalton_rule = if dalton_enabled { DALTON_RULE } else { "" };
    format!("{READING_RULES}\n\n{ANSWER_RULES}{dalton_rule}\n\n{group_rules}{level_names}")
}

fn request_text(subjects: &[SubjectDto]) -> String {
    use std::fmt::Write;

    let mut out = "Read this timetable.".to_owned();
    if subjects.is_empty() {
        return out;
    }
    out.push_str(
        " The group already has these subjects and courses. Where the plan means one of them, \
         give it exactly this name and category:",
    );
    for subject in subjects {
        let _ = write!(
            out,
            "\n- {:?}, category {}",
            subject.name,
            serde_json::json!(subject.category)
        );
        for (index, course) in subject.courses.iter().enumerate() {
            let before = if index == 0 { ", courses " } else { ", " };
            let _ = write!(out, "{before}{:?}", course.name);
            if let Some(course_type) = course.course_type {
                let _ = write!(out, " ({})", type_label(course_type));
            }
        }
    }
    out
}

/// Every property is required and none of the numbers is bounded, since not
/// every model provider accepts more than that in a schema.
fn response_schema() -> serde_json::Value {
    let lines = serde_json::json!({ "type": "array", "items": { "type": "string" } });
    serde_json::json!({
        "type": "object",
        "properties": {
            "periods": lines,
            "lessons": lines,
            "subjects": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": { "type": "string" },
                        "category": { "type": "string" },
                        "code": { "type": ["string", "null"] },
                        "courses": lines
                    },
                    "required": ["name", "category", "code", "courses"],
                    "additionalProperties": false
                }
            }
        },
        "required": ["periods", "lessons", "subjects"],
        "additionalProperties": false
    })
}

/// Builds a deduplicated, validated plan of new subjects and courses to create
/// from `raw` before finalizing lessons.
pub fn plan_provisioning(
    raw: &RawScheduleImport,
    group_type: GroupType,
    existing_subjects: &[SubjectDto],
) -> ProvisioningPlan {
    let mut plan = ProvisioningPlan::default();
    let lessons: Vec<ReadLesson> = raw
        .lessons
        .iter()
        .filter_map(|line| ReadLesson::from_line(line))
        .collect();

    for read in &raw.subjects {
        plan_subject(&mut plan, read, &lessons, group_type, existing_subjects);
    }
    // A code the model forgot to explain still names its subject, so that no
    // lesson is lost.
    for lesson in &lessons {
        if plan.meanings_of(lesson.code).is_empty() {
            let forgotten = RawSubject {
                name: lesson.code.to_owned(),
                category: None,
                code: Some(lesson.code.to_owned()),
                courses: Vec::new(),
            };
            plan_subject(
                &mut plan,
                &forgotten,
                &lessons,
                group_type,
                existing_subjects,
            );
        }
    }

    plan
}

fn plan_subject(
    plan: &mut ProvisioningPlan,
    read: &RawSubject,
    lessons: &[ReadLesson],
    group_type: GroupType,
    existing_subjects: &[SubjectDto],
) {
    let subject_code = read
        .code
        .as_deref()
        .map(str::trim)
        .filter(|c| !c.is_empty());
    let key = subject_key(&read.name);
    if key == DALTON {
        let codes = read.courses.iter().map(|line| parts::<1>(line)[0]);
        for code in subject_code.into_iter().chain(codes) {
            plan.explain(code, Meaning::Dalton);
        }
        return;
    }
    let name = built_in_subject_key(&read.name).unwrap_or(&read.name);
    let Some(name) = clean_display_name(name, SUBJECT_NAME_MAX_CHARS) else {
        return;
    };

    let existing = existing_subjects
        .iter()
        .find(|subject| subject_key(&subject.name) == key);
    let planned = plan
        .new_subjects
        .iter()
        .position(|subject| subject_key(subject.name.as_str()) == key);
    let category = match (existing, planned) {
        (Some(subject), _) => subject.category,
        (None, Some(index)) => plan.new_subjects[index].category,
        (None, None) => resolve_planned_category(
            group_type,
            read.category.as_deref(),
            !read.courses.is_empty(),
        ),
    };

    let mut courses: Vec<ReadCourse> = read
        .courses
        .iter()
        .filter_map(|line| ReadCourse::from_line(line, group_type, category))
        .collect();
    let existing_courses = existing.map_or(&[][..], |subject| &subject.courses);
    if group_type == GroupType::Abitur {
        courses = split_by_band(&courses, lessons, existing_courses);
    }
    let names = unique_course_names(&courses, existing_courses);

    let stored_name = match existing {
        Some(subject) => subject.name.clone(),
        None => name.as_str().to_owned(),
    };
    if let Some(code) = subject_code {
        plan.explain(
            code,
            Meaning::Lesson {
                subject: stored_name.clone(),
                course: None,
                band: None,
            },
        );
    }
    for (course, course_name) in courses.iter().zip(&names) {
        plan.explain(
            course.code,
            Meaning::Lesson {
                subject: stored_name.clone(),
                course: Some(course_name.as_str().to_owned()),
                band: course.band.clone(),
            },
        );
    }

    let new_courses = courses
        .iter()
        .zip(names)
        .map(|(course, name)| (name, course.course_type));
    if let Some(subject) = existing {
        for (name, course_type) in new_courses {
            let known = subject
                .courses
                .iter()
                .any(|course| same_name(&course.name, name.as_str()))
                || plan.courses_for_existing.iter().any(|course| {
                    course.subject_id == subject.id
                        && same_name(course.name.as_str(), name.as_str())
                });
            let added = plan
                .courses_for_existing
                .iter()
                .filter(|course| course.subject_id == subject.id)
                .count();
            if !known && added < MAX_NEW_COURSES_PER_SUBJECT {
                plan.courses_for_existing.push(PlannedExistingCourse {
                    subject_id: subject.id,
                    name,
                    course_type,
                });
            }
        }
        return;
    }

    let index = match planned {
        Some(index) => index,
        None if plan.new_subjects.len() >= MAX_NEW_SUBJECTS => return,
        None => {
            plan.new_subjects.push(PlannedSubject {
                name,
                category,
                courses: Vec::new(),
            });
            plan.new_subjects.len() - 1
        }
    };
    let planned = &mut plan.new_subjects[index].courses;
    for (name, course_type) in new_courses {
        let known = planned
            .iter()
            .any(|course| same_name(course.name.as_str(), name.as_str()));
        if !known && planned.len() < MAX_NEW_COURSES_PER_SUBJECT {
            planned.push(PlannedCourse { name, course_type });
        }
    }
}

/// A plan often prints only the teacher for both of their courses in a subject,
/// which models easily take for one. The courses of a year group run in bands,
/// though: two of them have different neighbours, and each takes up as many
/// periods as the subject's other courses.
fn split_by_band<'a>(
    courses: &[ReadCourse<'a>],
    lessons: &[ReadLesson],
    existing: &[CourseDto],
) -> Vec<ReadCourse<'a>> {
    // In two weeks, since some lessons take place only in every other.
    let periods = |course: &ReadCourse, band: Option<&Band>| -> usize {
        lessons
            .iter()
            .filter(|lesson| lesson.code == course.code)
            .map(|lesson| {
                let weeks = if lesson.ab_week.is_some() { 1 } else { 2 };
                let own = (lesson.first..=lesson.last)
                    .filter(|&period| band.is_none_or(|band| band.contains(&(lesson.day, period))));
                own.count() * weeks
            })
            .sum()
    };
    let split = |course: &ReadCourse<'a>| {
        let mut usual: Vec<usize> = courses
            .iter()
            .filter(|other| other.code != course.code && other.course_type == course.course_type)
            .map(|other| periods(other, None))
            .filter(|&periods| periods > 0)
            .collect();
        usual.sort_unstable();
        let usual = usual
            .get(usual.len() / 2)
            .copied()
            .unwrap_or(match course.course_type {
                Some(CourseType::Lk) => 2 * 5,
                _ => 2 * 3,
            });
        let bands = bands_of(course.code, lessons)?;
        if bands.len() < 2 || bands.iter().any(|band| periods(course, Some(band)) < usual) {
            return None;
        }

        let name = course.name.as_str();
        let teacher = name.trim_end_matches(|c: char| c.is_ascii_digit() || c == ' ');
        let is_known = |name: &str| existing.iter().any(|known| same_name(&known.name, name));
        // The group uses it as one course already.
        if is_known(name) && !is_known(&format!("{teacher} 2")) {
            return None;
        }
        let numbered: Vec<ReadCourse> = bands
            .into_iter()
            .zip(1..)
            .filter_map(|(band, number)| {
                let name = format!("{teacher} {number}");
                Some(ReadCourse {
                    name: clean_display_name(&name, COURSE_NAME_MAX_CHARS)?,
                    band: Some(band),
                    ..course.clone()
                })
            })
            .collect();
        let is_taken = |name: &str| {
            let mut others = courses.iter().filter(|other| other.code != course.code);
            others.any(|other| same_name(other.name.as_str(), name))
        };
        let is_free = numbered.iter().all(|c| !is_taken(c.name.as_str()));
        is_free.then_some(numbered)
    };

    courses
        .iter()
        .flat_map(|course| split(course).unwrap_or_else(|| vec![course.clone()]))
        .collect()
}

/// When the lessons of a code are, together if they share a neighbour. `None` if
/// one has no neighbour, which leaves open where it belongs.
fn bands_of(code: &str, lessons: &[ReadLesson]) -> Option<Vec<Band>> {
    let periods: Band = lessons
        .iter()
        .filter(|lesson| lesson.code == code)
        .flat_map(|lesson| (lesson.first..=lesson.last).map(|period| (lesson.day, period)))
        .collect();
    let mut bands: Vec<(HashSet<&str>, Band)> = Vec::new();
    for (day, period) in periods {
        let mut neighbours: HashSet<&str> = lessons
            .iter()
            .filter(|other| other.code != code && other.takes_place(day, period))
            .map(|other| other.code)
            .collect();
        if neighbours.is_empty() {
            return None;
        }
        let mut band = Band::from([(day, period)]);
        let (same, others): (Vec<_>, Vec<_>) = bands
            .into_iter()
            .partition(|(known, _)| !known.is_disjoint(&neighbours));
        for (known, periods) in same {
            neighbours.extend(known);
            band.extend(periods);
        }
        bands = others;
        bands.push((neighbours, band));
    }
    let mut bands: Vec<Band> = bands.into_iter().map(|(_, band)| band).collect();
    bands.sort();
    Some(bands)
}

/// The courses' names without their type, which the app shows beside them. A
/// subject's names are unique, though: with an LK 1 and a GK 1, or an LK and a
/// GK of the same teacher, they keep it. Two Grundkurse of one teacher get what
/// tells their codes apart.
fn unique_course_names(courses: &[ReadCourse], existing: &[CourseDto]) -> Vec<DisplayName> {
    let short: Vec<String> = courses
        .iter()
        .map(|course| strip_redundant_course_type(course.name.as_str(), course.course_type))
        .collect();
    let ambiguous = courses.iter().zip(&short).any(|(course, name)| {
        let others = courses
            .iter()
            .zip(&short)
            .map(|(other, name)| (name.as_str(), other.course_type));
        others
            .chain(existing.iter().map(|c| (c.name.as_str(), c.course_type)))
            .any(|(other, other_type)| same_name(other, name) && other_type != course.course_type)
    });

    courses
        .iter()
        .zip(short)
        .map(|(course, short)| {
            if existing
                .iter()
                .any(|c| same_name(&c.name, course.name.as_str()))
            {
                return course.name.clone();
            }
            let name = match course.course_type {
                Some(course_type) if ambiguous => format!("{} {short}", type_label(course_type)),
                _ => short,
            };
            let name = match difference_to_namesakes(course, courses) {
                Some(difference) => format!("{name} {difference}"),
                None => name,
            };
            clean_display_name(&name, COURSE_NAME_MAX_CHARS).unwrap_or_else(|| course.name.clone())
        })
        .collect()
}

/// What tells a course of a year group from others with its name and type: the
/// number in its code, or the code itself. A code that is only cut off (SH and
/// SHR) means the same course.
fn difference_to_namesakes(course: &ReadCourse, courses: &[ReadCourse]) -> Option<String> {
    course.course_type?;
    let digits = |code: &str| -> String { code.chars().filter(char::is_ascii_digit).collect() };
    let mut namesakes = courses
        .iter()
        .filter(|other| other.course_type == course.course_type)
        .filter(|other| same_name(other.name.as_str(), course.name.as_str()))
        .filter(|other| {
            !other.code.starts_with(course.code) && !course.code.starts_with(other.code)
        })
        .peekable();
    namesakes.peek()?;
    let number = digits(course.code);
    if !number.is_empty() && namesakes.all(|other| digits(other.code) != number) {
        return Some(number);
    }
    let code = course.code.replace(course.name.as_str(), "");
    Some(code.trim().to_owned())
}

/// Summary of what provisioning actually created in the group.
#[derive(Debug, Default)]
pub struct ProvisionedOutcome {
    pub created_subjects: Vec<String>,
    pub created_courses: usize,
}

impl GroupAdminService {
    /// Creates the plan's subjects and courses. One that cannot be created is
    /// left out, so the import still gives everything else it read.
    pub async fn provision(
        &self,
        tenant_id: Uuid,
        user_id: Uuid,
        plan: &ProvisioningPlan,
    ) -> ProvisionedOutcome {
        let mut outcome = ProvisionedOutcome::default();

        for planned in &plan.new_subjects {
            let created = self
                .create_subject(
                    tenant_id,
                    user_id,
                    &planned.name,
                    Some(planned.category),
                    false,
                )
                .await;
            let Some(subject) = created_or_skipped("subject", created) else {
                continue;
            };
            for course in &planned.courses {
                let created = self
                    .create_course(
                        tenant_id,
                        user_id,
                        subject.id,
                        &course.name,
                        course.course_type,
                    )
                    .await;
                outcome.created_courses +=
                    usize::from(created_or_skipped("course", created).is_some());
            }
            outcome.created_subjects.push(subject.name);
        }

        for course in &plan.courses_for_existing {
            let created = self
                .create_course(
                    tenant_id,
                    user_id,
                    course.subject_id,
                    &course.name,
                    course.course_type,
                )
                .await;
            outcome.created_courses += usize::from(created_or_skipped("course", created).is_some());
        }

        outcome
    }
}

/// `None` for one the group already has by that name, or that failed.
fn created_or_skipped<T>(what: &str, created: AppResult<T>) -> Option<T> {
    match created {
        Ok(created) => Some(created),
        Err(AppError::NameTaken(_)) => None,
        Err(err) => {
            tracing::warn!("Skipping imported {what}: {err}");
            None
        }
    }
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
    raw: &RawScheduleImport,
    dalton_enabled: bool,
    current_config: &ScheduleConfigDto,
    all_subjects: &[SubjectDto],
    plan: &ProvisioningPlan,
    outcome: ProvisionedOutcome,
) -> ImportedScheduleDto {
    let read: Vec<ReadLesson> = raw
        .lessons
        .iter()
        .filter_map(|line| ReadLesson::from_line(line))
        .take(MAX_LESSONS)
        .collect();
    // The app counts its slots from 1, so a period 0 only takes one if lessons
    // are in it.
    let shift = i32::from(read.iter().any(|lesson| lesson.first == 0));

    let mut lessons = Vec::new();
    let mut unmatched_subjects: Vec<String> = Vec::new();
    let mut skipped_lessons = 0usize;

    for lesson in read {
        for meaning in plan.meanings_of(lesson.code) {
            let stretches = match meaning {
                Meaning::Lesson {
                    band: Some(band), ..
                } => lesson.stretches_in(band),
                _ => vec![(lesson.first, lesson.last)],
            };
            for (first, last) in stretches {
                let slot = first + shift;
                if slot > MAX_PERIODS {
                    continue;
                }
                let imported = ImportedLessonDto {
                    day: lesson.day,
                    slot,
                    duration: (last - first + 1).min(MAX_PERIODS - slot + 1),
                    room: lesson.room.clone(),
                    subject_id: None,
                    subject_name: None,
                    course_id: None,
                    course_name: None,
                    is_dalton: false,
                    ab_week: lesson.ab_week,
                };
                let (subject, course) = match meaning {
                    Meaning::Dalton if dalton_enabled => {
                        let dalton = ImportedLessonDto {
                            is_dalton: true,
                            ..imported
                        };
                        add_lesson(&mut lessons, dalton);
                        continue;
                    }
                    Meaning::Dalton => (lesson.code, None),
                    Meaning::Lesson {
                        subject, course, ..
                    } => (subject.as_str(), course.as_deref()),
                };

                let key = subject_key(subject);
                let Some(found) = all_subjects.iter().find(|s| subject_key(&s.name) == key) else {
                    skipped_lessons += 1;
                    if !unmatched_subjects.iter().any(|name| name == subject) {
                        unmatched_subjects.push(subject.to_owned());
                    }
                    continue;
                };
                let course =
                    course.and_then(|name| found.courses.iter().find(|c| same_name(&c.name, name)));
                add_lesson(
                    &mut lessons,
                    ImportedLessonDto {
                        subject_id: Some(found.id),
                        subject_name: Some(found.name.clone()),
                        course_id: course.map(|c| c.id),
                        course_name: course.map(|c| c.name.clone()),
                        ..imported
                    },
                );
            }
        }
    }

    let last_slot = lessons
        .iter()
        .map(|lesson| lesson.slot + lesson.duration - 1)
        .max();
    let periods: Vec<ReadPeriod> = raw
        .periods
        .iter()
        .filter_map(|line| ReadPeriod::from_line(line))
        .map(|period| ReadPeriod {
            number: period.number + shift,
            ..period
        })
        .collect();
    let (schedule_config, detected_config) =
        resolve_schedule_config(&periods, last_slot, current_config);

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

/// When the day's slots start and end, from the times printed beside `periods`,
/// whose numbers are slots by now. What the picture does not tell stays as in
/// `current`. The day ends with the last lesson: many plans have rows for an
/// evening nobody has school in.
fn resolve_schedule_config(
    periods: &[ReadPeriod],
    last_slot: Option<i32>,
    current: &ScheduleConfigDto,
) -> (ScheduleConfigDto, DetectedScheduleConfigDto) {
    let total_slots = last_slot.unwrap_or(current.total_slots);
    let mut detected = DetectedScheduleConfigDto {
        total_slots: last_slot.is_some(),
        ..Default::default()
    };
    // A timetable says nothing about short days.
    let short_day = current.short_day.as_ref().map(|short| ShortDayTimesDto {
        breaks: filter_breaks_for_slots(&short.breaks, total_slots),
        ..short.clone()
    });

    // The (slot, start) of every period whose start is known, in order.
    let mut starts: Vec<(i32, i32)> = Vec::new();
    for period in periods {
        if let Some(start) = period.start
            && starts.last().map_or(period.number == 1, |&(slot, before)| {
                period.number > slot && start > before
            })
        {
            starts.push((period.number, start));
        }
    }
    let Some(&(_, day_start)) = starts.first() else {
        let config = ScheduleConfigDto {
            total_slots,
            breaks: filter_breaks_for_slots(&current.breaks, total_slots),
            day_breaks: filter_day_breaks_for_slots(&current.day_breaks, total_slots),
            short_day,
            ..current.clone()
        };
        return (config, detected);
    };
    detected.start_time = true;

    let lesson_duration_mins = match most_common_length(periods) {
        Some(mins) => {
            detected.lesson_duration_mins = true;
            mins
        }
        None => current.lesson_duration_mins,
    };

    // Every lesson is equally long in the app. After one that is shorter in the
    // picture the next starts late, until a break is long enough to catch up.
    let mut breaks = BTreeMap::new();
    let mut at = day_start;
    for pair in starts.windows(2) {
        let [(slot, _), (next_slot, next_start)] = *pair else {
            continue;
        };
        let end = at + (next_slot - slot) * lesson_duration_mins;
        let pause = (next_start - end).clamp(0, MAX_BREAK_MINS);
        if pause > 0 && slot < total_slots {
            breaks.insert(slot, pause);
        }
        at = end + pause;
    }
    detected.breaks = !breaks.is_empty();

    let config = ScheduleConfigDto {
        start_time: format!("{:02}:{:02}", day_start / 60, day_start % 60),
        total_slots,
        lesson_duration_mins,
        breaks,
        day_breaks: BTreeMap::new(),
        short_day,
    };
    (config, detected)
}

/// How long most periods are, the longer length if two are as common.
fn most_common_length(periods: &[ReadPeriod]) -> Option<i32> {
    let mut counts: BTreeMap<i32, usize> = BTreeMap::new();
    for period in periods {
        if let (Some(start), Some(end)) = (period.start, period.end)
            && LESSON_MINS.contains(&(end - start))
        {
            *counts.entry(end - start).or_default() += 1;
        }
    }
    counts
        .into_iter()
        .max_by_key(|&(_, count)| count)
        .map(|(mins, _)| mins)
}

fn parse_ab_week(raw: &str) -> Option<AbWeek> {
    match raw {
        "A" | "a" => Some(AbWeek::A),
        "B" | "b" => Some(AbWeek::B),
        _ => None,
    }
}

fn parse_time(raw: &str) -> Option<i32> {
    let time = NaiveTime::parse_from_str(raw, "%H:%M").ok()?;
    i32::try_from(time.hour() * 60 + time.minute()).ok()
}

fn clean_room(raw: &str) -> Option<String> {
    let room: String = raw
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_ROOM_CHARS)
        .collect();
    (!room.is_empty()).then_some(room)
}

const fn type_label(course_type: CourseType) -> &'static str {
    match course_type {
        CourseType::Gk => "GK",
        CourseType::Lk => "LK",
        CourseType::Zk => "ZK",
    }
}

fn same_name(a: &str, b: &str) -> bool {
    a.trim().to_lowercase() == b.trim().to_lowercase()
}

/// The same for every name of a subject, such as "Mathe" and "math".
fn subject_key(name: &str) -> String {
    let trimmed = name.trim();
    match built_in_subject_key(trimmed) {
        Some(key) => key.to_owned(),
        None => trimmed.to_lowercase(),
    }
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

fn clean_display_name(raw: &str, max_chars: usize) -> Option<DisplayName> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(max_chars)
        .collect();
    DisplayName::parse(&cleaned, max_chars, "name").ok()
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

/// The category of a new subject. In a class only an elective or extra subject
/// asks members for their course, and only one with courses can.
fn resolve_planned_category(
    group_type: GroupType,
    raw: Option<&str>,
    has_courses: bool,
) -> SubjectCategory {
    let read = raw
        .and_then(parse_lowercase::<SubjectCategory>)
        .filter(|&category| group_type.allows_category(category))
        .unwrap_or_else(|| group_type.default_category());
    match read {
        SubjectCategory::Core if has_courses => SubjectCategory::Elective,
        SubjectCategory::Elective if !has_courses => SubjectCategory::Core,
        category => category,
    }
}

fn resolve_planned_course_type(
    group_type: GroupType,
    category: SubjectCategory,
    raw: &str,
) -> Option<CourseType> {
    resolve_course_type(group_type, category, parse_lowercase(raw))
        .or_else(|_| resolve_course_type(group_type, category, None))
        .ok()
        .flatten()
}

fn parse_lowercase<T: for<'de> Deserialize<'de>>(raw: &str) -> Option<T> {
    serde_json::from_value(raw.trim().to_lowercase().into()).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(periods: &[&str], lessons: &[&str], subjects: Vec<RawSubject>) -> RawScheduleImport {
        let lines = |lines: &[&str]| lines.iter().map(|line| (*line).to_owned()).collect();
        RawScheduleImport {
            periods: lines(periods),
            lessons: lines(lessons),
            subjects,
        }
    }

    fn subject(name: &str, category: &str, code: Option<&str>, courses: &[&str]) -> RawSubject {
        RawSubject {
            name: name.to_owned(),
            category: Some(category.to_owned()),
            code: code.map(str::to_owned),
            courses: courses.iter().map(|line| (*line).to_owned()).collect(),
        }
    }

    fn stored(id: u128, name: &str, courses: &[(&str, Option<CourseType>)]) -> SubjectDto {
        SubjectDto {
            id: Uuid::from_u128(id),
            name: name.to_owned(),
            category: SubjectCategory::Mandatory,
            is_dalton: false,
            courses: courses
                .iter()
                .zip(id + 1..)
                .map(|(&(name, course_type), id)| CourseDto {
                    id: Uuid::from_u128(id),
                    name: name.to_owned(),
                    course_type,
                })
                .collect(),
        }
    }

    fn names(plan: &ProvisioningPlan) -> Vec<(&str, Vec<&str>)> {
        plan.new_subjects
            .iter()
            .map(|subject| {
                let courses = subject.courses.iter().map(|c| c.name.as_str()).collect();
                (subject.name.as_str(), courses)
            })
            .collect()
    }

    /// The import with every planned subject and course created.
    fn import(raw: &RawScheduleImport, group_type: GroupType) -> ImportedScheduleDto {
        let plan = plan_provisioning(raw, group_type, &[]);
        let created: Vec<SubjectDto> = plan
            .new_subjects
            .iter()
            .zip(1..)
            .map(|(subject, id)| {
                let courses: Vec<_> = subject
                    .courses
                    .iter()
                    .map(|c| (c.name.as_str(), c.course_type))
                    .collect();
                stored(id * 100, subject.name.as_str(), &courses)
            })
            .collect();
        finalize(
            raw,
            true,
            &ScheduleConfigDto::default(),
            &created,
            &plan,
            ProvisionedOutcome::default(),
        )
    }

    #[test]
    fn a_lesson_line_gives_its_periods_room_and_week() {
        let lesson = ReadLesson::from_line("3 | 1-2 | Sp | S 21 | B").unwrap();
        assert_eq!((lesson.day, lesson.first, lesson.last), (3, 1, 2));
        assert_eq!((lesson.code, lesson.room.as_deref()), ("Sp", Some("S 21")));
        assert_eq!(lesson.ab_week, Some(AbWeek::B));

        let short = ReadLesson::from_line("5 | 10 | M").unwrap();
        assert_eq!((short.first, short.last), (10, 10));
        assert_eq!((short.room, short.ab_week), (None, None));

        for broken in [
            "",
            "Mo | 1 | M",
            "8 | 1 | M",
            "1 | 2-1 | M",
            "1 | x | M",
            "1 | 1 |",
        ] {
            assert!(ReadLesson::from_line(broken).is_none(), "{broken}");
        }
    }

    #[test]
    fn only_what_the_group_does_not_have_is_planned() {
        let existing = [stored(10, "Mathe", &[("NH", Some(CourseType::Lk))])];
        let raw = answer(
            &[],
            &[],
            vec![
                subject(
                    "math",
                    "mandatory",
                    None,
                    &["M NH | NH | lk", "m WH | WH | gk"],
                ),
                subject("Informatik", "optional", None, &["if TA | TA | gk"]),
                subject("Pädagogik", "optional", None, &["pa LA | LA | gk"]),
                subject("dalton", "optional", Some("DA"), &[]),
            ],
        );

        let plan = plan_provisioning(&raw, GroupType::Abitur, &existing);

        assert_eq!(
            names(&plan),
            [("cs", vec!["TA"]), ("Pädagogik", vec!["LA"])]
        );
        assert_eq!(plan.courses_for_existing.len(), 1);
        assert_eq!(plan.courses_for_existing[0].subject_id, existing[0].id);
        assert_eq!(plan.courses_for_existing[0].name.as_str(), "WH");
    }

    #[test]
    fn courses_that_differ_only_in_their_type_or_number_keep_it_in_their_name() {
        let courses = |lines: &[&str]| {
            let raw = answer(&[], &[], vec![subject("biology", "optional", None, lines)]);
            let plan = plan_provisioning(&raw, GroupType::Abitur, &[]);
            let named = names(&plan).remove(0).1;
            named.into_iter().map(str::to_owned).collect::<Vec<_>>()
        };

        assert_eq!(
            courses(&["BI-LK1 | LK1 | lk", "BI-GK1 | 1 | gk", "BI-GK2 | 2 | gk"]),
            ["LK 1", "GK 1", "GK 2"]
        );
        assert_eq!(
            courses(&["CH-LK1 | RicR | lk", "CH-GK2 | RicR | gk"]),
            ["LK RicR", "GK RicR"]
        );
        assert_eq!(courses(&["M-LK1 | LK1 | lk", "M-GK2 | 2 | gk"]), ["1", "2"]);
        assert_eq!(
            courses(&["CH-GK1 | WieD | gk", "CH-GK2 | WieD | gk"]),
            ["WieD 1", "WieD 2"]
        );
        assert_eq!(
            courses(&["fra Ke | Ke | gk", "FrDELF Ke | Ke | gk"]),
            ["Ke fra", "Ke FrDELF"]
        );
        // Two spellings of one course.
        assert_eq!(courses(&["ma SH | SHR | gk", "ma SHR | SHR | gk"]), ["SHR"]);
    }

    /// Two bands of a year group. WH teaches a course in each, and the plan calls
    /// both the same.
    const BANDS: [&str; 9] = [
        "1 | 1-2 | ma WH | A106",
        "1 | 1-2 | DE ME | A307",
        "3 | 7-8 | ma WH | A106",
        "3 | 7 | DE ME | A307",
        "3 | 8 | de PR | A206",
        "5 | 1-2 | ma WH | A310",
        "5 | 1-2 | de PR | A312",
        "4 | 1-2 | ma NX | A101",
        "5 | 4 | ma NX | A101",
    ];

    fn band_subjects(teacher: &str) -> Vec<RawSubject> {
        let wh = format!("ma WH | {teacher} | gk");
        vec![
            subject("math", "mandatory", None, &[&wh, "ma NX | NX | gk"]),
            subject(
                "german",
                "mandatory",
                None,
                &["DE ME | ME | lk", "de PR | PR | gk"],
            ),
        ]
    }

    #[test]
    fn two_courses_of_one_teacher_are_told_apart_by_their_neighbours() {
        let raw = answer(&[], &BANDS, band_subjects("WH"));
        assert_eq!(
            names(&plan_provisioning(&raw, GroupType::Abitur, &[])),
            [
                ("math", vec!["WH 1", "WH 2", "NX"]),
                ("german", vec!["ME", "PR"])
            ]
        );

        let imported = import(&raw, GroupType::Abitur);
        let lessons_of = |name: &str| -> Vec<(i32, i32, i32)> {
            imported
                .lessons
                .iter()
                .filter(|lesson| lesson.course_name.as_deref() == Some(name))
                .map(|lesson| (lesson.day, lesson.slot, lesson.duration))
                .collect()
        };
        // On Wednesday the second follows right after the first.
        assert_eq!(lessons_of("WH 1"), [(1, 1, 2), (3, 7, 1)]);
        assert_eq!(lessons_of("WH 2"), [(3, 8, 1), (5, 1, 2)]);
        assert_eq!(imported.lessons.len(), BANDS.len() + 1);
    }

    #[test]
    fn a_course_with_no_more_periods_than_the_others_stays_one() {
        // The same lessons, but a course of maths takes six periods here.
        let mut lessons = BANDS.to_vec();
        lessons.push("2 | 1-3 | ma NX | A101");
        let raw = answer(&[], &lessons, band_subjects("WH"));
        let plan = plan_provisioning(&raw, GroupType::Abitur, &[]);
        assert_eq!(names(&plan)[0].1, ["WH", "NX"]);
    }

    #[test]
    fn two_courses_of_one_teacher_get_the_names_the_group_has() {
        let gk = Some(CourseType::Gk);
        let missing = |teacher: &str, courses: &[&str]| {
            let courses: Vec<_> = courses.iter().map(|name| (*name, gk)).collect();
            let raw = answer(&[], &BANDS, band_subjects(teacher));
            let plan = plan_provisioning(
                &raw,
                GroupType::Abitur,
                &[
                    stored(10, "math", &courses),
                    stored(20, "german", &[("ME", None), ("PR", None)]),
                ],
            );
            let added = plan.courses_for_existing.iter();
            added
                .map(|c| c.name.as_str().to_owned())
                .collect::<Vec<_>>()
        };
        assert!(missing("WH", &["WH 1", "WH 2", "NX"]).is_empty());
        assert!(missing("WH 1", &["WH 1", "WH 2", "NX"]).is_empty());
        // Someone decided that it is one course.
        assert!(missing("WH", &["WH", "NX"]).is_empty());
    }

    #[test]
    fn codes_that_differ_in_their_case_are_different_courses() {
        let raw = answer(
            &[],
            &["1 | 1 | E | A1", "2 | 1 | e | A2", "3 | 1 | PH | A3"],
            vec![
                subject("english", "optional", None, &["E | LK | lk", "e | GK | gk"]),
                subject("physics", "optional", None, &["ph | GK | gk"]),
            ],
        );
        let imported = import(&raw, GroupType::Abitur);
        let courses: Vec<_> = imported
            .lessons
            .iter()
            .map(|lesson| (lesson.day, lesson.course_name.as_deref().unwrap()))
            .collect();
        assert_eq!(courses, [(1, "LK"), (2, "GK"), (3, "GK")]);
    }

    #[test]
    fn an_import_done_again_adds_nothing() {
        let existing = [stored(
            10,
            "biology",
            &[
                ("LK 1", Some(CourseType::Lk)),
                ("GK 1", Some(CourseType::Gk)),
            ],
        )];
        for lines in [
            ["BI-LK1 | LK 1 | lk", "BI-GK1 | GK 1 | gk"],
            ["BI-LK1 | 1 | lk", "BI-GK1 | 1 | gk"],
        ] {
            let raw = answer(&[], &[], vec![subject("biology", "optional", None, &lines)]);
            let plan = plan_provisioning(&raw, GroupType::Abitur, &existing);
            assert!(plan.courses_for_existing.is_empty(), "{lines:?}");
        }
    }

    #[test]
    fn a_class_is_asked_only_about_subjects_with_courses() {
        let raw = answer(
            &[],
            &[],
            vec![
                subject(
                    "religion",
                    "core",
                    None,
                    &["ev | Evangelisch", "eth | Ethik"],
                ),
                subject("french", "elective", Some("F"), &[]),
                subject("Chor", "extra", None, &["Chor | Chor"]),
            ],
        );
        let plan = plan_provisioning(&raw, GroupType::Regular, &[]);

        let categories: Vec<_> = plan.new_subjects.iter().map(|s| s.category).collect();
        assert_eq!(
            categories,
            [
                SubjectCategory::Elective,
                SubjectCategory::Core,
                SubjectCategory::Extra
            ]
        );
        assert_eq!(plan.new_subjects[0].courses[0].course_type, None);
    }

    #[test]
    fn lessons_find_the_subjects_and_courses_of_their_codes() {
        let raw = answer(
            &[],
            &[
                "1 | 1-2 | IF ta | C12",
                "2 | 3 | da | | B",
                "2 | 4 | Astronomie",
            ],
            vec![
                subject("cs", "optional", None, &["IF TA | TA | lk"]),
                subject("dalton", "optional", Some("DA"), &[]),
            ],
        );

        let result = import(&raw, GroupType::Abitur);

        let [cs, dalton, forgotten] = &result.lessons[..] else {
            panic!("{:?}", result.lessons);
        };
        assert_eq!(
            (cs.slot, cs.duration, cs.room.as_deref()),
            (1, 2, Some("C12"))
        );
        assert_eq!(cs.subject_name.as_deref(), Some("cs"));
        assert_eq!(cs.course_name.as_deref(), Some("TA"));
        assert!(dalton.is_dalton && dalton.subject_id.is_none());
        assert_eq!(dalton.ab_week, Some(AbWeek::B));
        assert_eq!(forgotten.subject_name.as_deref(), Some("Astronomie"));
        assert_eq!(result.skipped_lessons, 0);
    }

    #[test]
    fn a_code_for_two_courses_is_a_lesson_of_each() {
        let courses = &["Frz. / Rus. | french", "Frz. / Rus. | russian"];
        let raw = answer(
            &[],
            &["2 | 3-4 | Frz. / Rus. | A104"],
            vec![subject("2. Fremdsprache", "elective", None, courses)],
        );
        let result = import(&raw, GroupType::Regular);

        let read: Vec<_> = result
            .lessons
            .iter()
            .map(|lesson| (lesson.slot, lesson.course_name.as_deref()))
            .collect();
        assert_eq!(read, [(3, Some("french")), (3, Some("russian"))]);
    }

    #[test]
    fn subjects_that_could_not_be_created_are_named_once() {
        let raw = answer(
            &[],
            &["1 | 1 | Pä", "2 | 1 | Pä", "3 | 1 | M"],
            vec![
                subject("Pädagogik", "core", Some("Pä"), &[]),
                subject("math", "core", Some("M"), &[]),
            ],
        );
        let existing = [stored(10, "Mathe", &[])];
        let plan = plan_provisioning(&raw, GroupType::Regular, &existing);
        let result = finalize(
            &raw,
            false,
            &ScheduleConfigDto::default(),
            &existing,
            &plan,
            ProvisionedOutcome::default(),
        );

        assert_eq!(result.lessons.len(), 1);
        assert_eq!(result.skipped_lessons, 2);
        assert_eq!(result.unmatched_subjects, ["Pädagogik"]);
    }

    #[test]
    fn a_period_0_takes_a_slot_only_if_lessons_are_in_it() {
        let periods = [
            "0 | 07:10 | 07:55",
            "1 | 08:00 | 08:45",
            "2 | 08:45 | 09:30",
        ];
        let math = || vec![subject("math", "core", Some("M"), &[])];

        let without = import(
            &answer(&periods, &["1 | 1-2 | M"], math()),
            GroupType::Regular,
        );
        assert_eq!(without.lessons[0].slot, 1);
        assert_eq!(without.schedule_config.start_time, "08:00");
        assert_eq!(without.schedule_config.total_slots, 2);

        let with = import(
            &answer(&periods, &["1 | 0 | M", "1 | 1-2 | M"], math()),
            GroupType::Regular,
        );
        assert_eq!((with.lessons[0].slot, with.lessons[1].slot), (1, 2));
        assert_eq!(with.schedule_config.start_time, "07:10");
        assert_eq!(with.schedule_config.total_slots, 3);
        assert_eq!(with.schedule_config.breaks, BTreeMap::from([(1, 5)]));
    }

    fn times(periods: &[&str], last_slot: i32) -> ScheduleConfigDto {
        let periods: Vec<_> = periods
            .iter()
            .filter_map(|line| ReadPeriod::from_line(line))
            .collect();
        resolve_schedule_config(&periods, Some(last_slot), &ScheduleConfigDto::default()).0
    }

    #[test]
    fn breaks_are_what_lies_between_the_printed_times() {
        let config = times(
            &[
                "1 | 7:50 | 8:35",
                "2 | 8:35 | 9:20",
                "3 | 9:40 | 10:25",
                "4 | 10:30 | 11:15",
                "5 | 11:15 | 12:00",
            ],
            4,
        );
        assert_eq!(config.start_time, "07:50");
        assert_eq!((config.lesson_duration_mins, config.total_slots), (45, 4));
        assert_eq!(config.breaks, BTreeMap::from([(2, 20), (3, 5)]));
    }

    #[test]
    fn a_period_without_a_row_is_no_break() {
        let config = times(
            &[
                "1 | 11:50 | 12:50",
                "3 | 13:50 | 14:50",
                "4 | 15:00 | 16:00",
            ],
            4,
        );
        assert_eq!(config.breaks, BTreeMap::from([(3, 10)]));
    }

    #[test]
    fn a_short_period_delays_the_next_only_until_a_break() {
        let config = times(
            &[
                "1 | 11:05 | 12:00",
                "2 | 12:00 | 12:35",
                "3 | 12:35 | 13:30",
                "4 | 14:00 | 14:55",
            ],
            4,
        );
        // 11:05, 12:00, 12:55 instead of 12:35, and on time again at 14:00.
        assert_eq!(config.breaks, BTreeMap::from([(3, 10)]));
    }

    #[test]
    fn without_times_the_day_stays_as_it_is() {
        let current = ScheduleConfigDto {
            breaks: BTreeMap::from([(2, 20), (8, 5)]),
            ..ScheduleConfigDto::default()
        };
        let periods = [1, 2, 3].map(|number| ReadPeriod {
            number,
            start: None,
            end: None,
        });
        let (config, detected) = resolve_schedule_config(&periods, Some(6), &current);

        assert_eq!(config.start_time, current.start_time);
        assert_eq!(config.total_slots, 6);
        assert_eq!(config.breaks, BTreeMap::from([(2, 20)]));
        assert!(detected.total_slots);
        assert!(!detected.start_time && !detected.lesson_duration_mins && !detected.breaks);
    }

    #[test]
    fn the_model_is_told_the_names_the_group_already_uses() {
        let subjects = [
            stored(10, "math", &[("NH", Some(CourseType::Lk)), ("WH", None)]),
            stored(20, "Pädagogik", &[]),
        ];
        let text = request_text(&subjects);
        assert!(text.contains("\n- \"math\", category \"mandatory\", courses \"NH\" (LK), \"WH\""));
        assert!(text.ends_with("\n- \"Pädagogik\", category \"mandatory\""));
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
