import type {
  Lesson,
  PastCourses,
  ScheduleCourse,
  ScheduleSubject,
} from '@/modules/schedule/types';
import { resolveLessonSubject, subjectsById } from './lesson';
import { isInEffect } from './timetables';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';

export interface PersonalLessonOptions {
  /** The courses the member takes. */
  courseIds: ReadonlySet<string>;
  /** The courses they took before those, in order. */
  pastCourses?: readonly PastCourses[];
  /** The member finished picking their courses in this group. */
  hasCourseSelection: boolean;
  /** The member wants to see only their own courses. */
  isPersonalized: boolean;
  /** The group schedules every course on its own (Abitur). */
  schedulesCoursesIndividually: boolean;
  /** Only lessons of this day's timetable count as hidden; by default all. */
  today?: string;
}

/** The courses a member took on the days from one to another, open where null. */
interface CourseChoice {
  from: string | null;
  until: string | null;
  takes: (courseId: string) => boolean;
  /** Their courses among those of a subject, one deleted since included. */
  ownOf: (
    subjectId: string | null,
    courses: readonly ScheduleCourse[],
  ) => Partial<ScheduleCourse>[];
}

function choicesOverTime(
  courseIds: ReadonlySet<string>,
  pastCourses: readonly PastCourses[],
): CourseChoice[] {
  const past = pastCourses.map(({ lastDay, courses }, index): CourseChoice => {
    const previous = pastCourses[index - 1];
    const taken = new Set(Object.values(courses));
    return {
      from: previous
        ? isoDate(addDays(parseIsoDate(previous.lastDay), 1))
        : null,
      until: lastDay,
      takes: (id) => taken.has(id),
      ownOf: (subjectId, offered) => {
        const id = subjectId ? courses[subjectId] : undefined;
        return id ? [offered.find((course) => course.id === id) ?? { id }] : [];
      },
    };
  });
  const last = pastCourses.at(-1);
  return [
    ...past,
    {
      from: last ? isoDate(addDays(parseIsoDate(last.lastDay), 1)) : null,
      until: null,
      takes: (id) => courseIds.has(id),
      ownOf: (_, offered) => offered.filter(({ id }) => courseIds.has(id)),
    },
  ];
}

/** The lesson on those of its days that lie among these; null if none do. */
function within(
  lesson: Lesson,
  { from, until }: Pick<CourseChoice, 'from' | 'until'>,
): Lesson | null {
  const validFrom =
    [lesson.validFrom, from]
      .filter((day) => !!day)
      .toSorted()
      .at(-1) ?? null;
  const validUntil =
    [lesson.validUntil, until].filter((day) => !!day).toSorted()[0] ?? null;
  return validFrom && validUntil && validUntil < validFrom
    ? null
    : { ...lesson, validFrom, validUntil };
}

/**
 * The group's lessons as the member sees them: a lesson for a whole subject
 * becomes one per course the member takes of it, and lessons of courses they
 * do not take are left out or marked, depending on the options. Each day goes
 * by the courses the member took then.
 */
export function personalLessons(
  lessons: readonly Lesson[],
  subjects: readonly ScheduleSubject[],
  {
    courseIds,
    pastCourses = [],
    hasCourseSelection,
    isPersonalized,
    schedulesCoursesIndividually,
    today,
  }: PersonalLessonOptions,
): { lessons: Lesson[]; hiddenCount: number } {
  const result: Lesson[] = [];
  let hiddenCount = 0;
  if (lessons.length === 0) return { lessons: result, hiddenCount };

  const subjectMap = subjectsById(subjects);

  const add = (lesson: Lesson, choice: CourseChoice) => {
    const { subjectId, subjectName, courses, ownCourseId, ownCourse } =
      resolveLessonSubject(lesson, subjectMap);

    // A lesson scheduled for one course is already personal — Abitur groups
    // schedule nearly all of them that way.
    if (ownCourseId) {
      result.push({
        ...lesson,
        _originalId: lesson.id,
        courseId: ownCourseId,
        courseName: ownCourse?.name,
        subjectName,
        outsideCourseSelection:
          hasCourseSelection && !choice.takes(ownCourseId),
      });
      return;
    }

    const ownCourses = choice.ownOf(subjectId, courses);

    // Without a course the lesson covers the whole group. In an Abitur group
    // that is what it means; a regular group splits it into the member's own
    // course of that subject.
    if (!isPersonalized || schedulesCoursesIndividually) {
      result.push({
        ...lesson,
        _originalId: lesson.id,
        subjectName,
        outsideCourseSelection:
          hasCourseSelection &&
          !schedulesCoursesIndividually &&
          courses.length > 0 &&
          ownCourses.length === 0,
      });
      return;
    }

    if (ownCourses.length === 0) {
      if (courses.length === 0) {
        result.push({ ...lesson, _originalId: lesson.id });
      } else if (
        choice.until === null &&
        (!today || isInEffect(lesson, today))
      ) {
        hiddenCount++;
      }
      return;
    }

    ownCourses.forEach((c) => {
      result.push({
        ...lesson,
        id: `${lesson.id}_${c.id}`,
        _originalId: lesson.id,
        courseId: c.id,
        courseName: c.name,
        subjectId,
        subjectName,
      });
    });
  };

  const choices = choicesOverTime(courseIds, pastCourses);
  for (const lesson of lessons) {
    for (const choice of choices) {
      const part = within(lesson, choice);
      if (part) add(part, choice);
    }
  }

  return { lessons: result, hiddenCount };
}
