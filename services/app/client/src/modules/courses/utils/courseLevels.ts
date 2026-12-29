import {
  normalizeSubjectCategory,
  resolveCourseType,
  type Course,
  type CourseType,
  type Subject,
} from '@/modules/courses/types';

/**
 * How a member of an Abitur group takes a subject, before the exact course is
 * known: not at all, as a Grund- or Leistungskurs, or, for a Zusatzkurs
 * subject, simply yes.
 */
export type CourseLevel = 'no' | 'gk' | 'lk' | 'yes';

const ABITUR = 'abitur';

function courseTypeOf(subject: Subject, course: Course): CourseType | null {
  return resolveCourseType(subject.category, ABITUR, course.courseType);
}

/**
 * The levels a subject offers, in display order. A Pflichtfach cannot be
 * dropped, a Zusatzkurs is only taken or not, and GK or LK show up only where
 * the subject runs a course of that type.
 */
export function courseLevelsOf(subject: Subject): CourseLevel[] {
  const category = normalizeSubjectCategory(subject.category, ABITUR);
  if (category === 'zk') return ['no', 'yes'];

  const types = new Set(
    (subject.courses ?? []).map((course) => courseTypeOf(subject, course)),
  );
  const levels = (['gk', 'lk'] as const).filter((level) => types.has(level));
  return category === 'optional' ? ['no', ...levels] : levels;
}

/** Courses of the subject a member at this level could attend. */
export function coursesAtLevel(subject: Subject, level: CourseLevel): Course[] {
  const courses = subject.courses ?? [];
  switch (level) {
    case 'no':
      return [];
    case 'yes':
      return courses;
    default:
      return courses.filter(
        (course) => courseTypeOf(subject, course) === level,
      );
  }
}

/**
 * Nothing for a subject that can be dropped; otherwise GK, the common case,
 * or whatever single level the subject runs.
 */
function defaultCourseLevel(
  levels: readonly CourseLevel[],
): CourseLevel | null {
  if (levels.includes('no')) return 'no';
  if (levels.includes('gk')) return 'gk';
  return levels[0] ?? null;
}

/** A level the member chose stays while its subject still offers it. */
export function withPickedLevels(
  levels: Readonly<Record<string, CourseLevel | null>>,
  levelOptions: ReadonlyMap<string, readonly CourseLevel[]>,
  picked: Readonly<Record<string, CourseLevel | null>>,
): Record<string, CourseLevel | null> {
  return Object.fromEntries(
    Object.entries(levels).map(([subjectId, level]) => {
      const own = picked[subjectId];
      return [
        subjectId,
        own && levelOptions.get(subjectId)?.includes(own) ? own : level,
      ];
    }),
  );
}

/** The level an enrolled course belongs to, when the subject still offers it. */
function levelOfEnrolledCourse(
  subject: Subject,
  courseId: string,
  offered: readonly CourseLevel[],
): CourseLevel | null {
  const course = (subject.courses ?? []).find((c) => c.id === courseId);
  if (!course) return null;

  const category = normalizeSubjectCategory(subject.category, ABITUR);
  if (category === 'zk') return offered.includes('yes') ? 'yes' : null;

  const type = courseTypeOf(subject, course);
  if (type === 'gk' || type === 'lk') {
    return offered.includes(type) ? type : null;
  }
  return null;
}

/**
 * Initial levels per subject. Re-opening setup with saved courses pre-fills
 * them and marks unchosen optional subjects as not taken; a fresh setup uses
 * the defaults.
 */
export function initialCourseLevels(
  subjects: readonly Subject[],
  levelOptions: ReadonlyMap<string, readonly CourseLevel[]>,
  enrolled: readonly { subjectId: string; courseId: string }[],
  hasSavedSetup: boolean,
): Record<string, CourseLevel | null> {
  const enrolledBySubject = new Map(
    enrolled.map(({ subjectId, courseId }) => [subjectId, courseId]),
  );
  const prefill =
    hasSavedSetup || subjects.some((s) => enrolledBySubject.has(s.id));

  return Object.fromEntries(
    subjects.map((subject) => {
      const offered = levelOptions.get(subject.id) ?? [];
      if (!prefill) return [subject.id, defaultCourseLevel(offered)];

      const courseId = enrolledBySubject.get(subject.id);
      if (courseId) {
        const level = levelOfEnrolledCourse(subject, courseId, offered);
        if (level) return [subject.id, level];
      }
      return [
        subject.id,
        offered.includes('no') ? 'no' : defaultCourseLevel(offered),
      ];
    }),
  );
}
