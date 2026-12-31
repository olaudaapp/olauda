import { minutesOfDay } from '@/common/utils/timeOfDay';
import type {
  Holiday,
  Lesson,
  Schedule,
  Substitution,
} from '@/modules/schedule/types';
import { holidayOn } from '@/modules/schedule/utils/holidays';
import {
  lessonLastSlot,
  scheduledLessonId,
} from '@/modules/schedule/utils/lesson';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import { timesOn } from '@/modules/schedule/utils/timetables';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';
import type { NoteLesson, NoteSummary } from '@/modules/notes/types';

/** One time a weekly lesson took place. */
export interface LessonOccurrence extends NoteLesson {
  /** The lesson as it took place, with its week's change applied. */
  lesson: Lesson;
  firstSlot: number;
  lastSlot: number;
}

/** The schedule, as the member sees it, with the changes of its weeks. */
export interface OccurrenceSchedule extends Schedule {
  substitutionsOfWeek: (weekStart: string) => readonly Substitution[];
  holidays: readonly Holiday[];
}

/** A subject, narrowed to one course or not. */
export interface LessonSubject {
  subjectId: string;
  courseId: string | null;
}

/*
 * A lesson for the whole subject belongs to each of its courses; a course's
 * own lesson only to that course.
 */
function isLessonOf(lesson: Lesson, { subjectId, courseId }: LessonSubject) {
  if (lesson.isDalton || lesson.subjectId !== subjectId) return false;
  return !lesson.courseId || !courseId || lesson.courseId === courseId;
}

// A lesson given over to another subject is as good as cancelled for its own.
const tookPlace = (lesson: Lesson) =>
  !lesson.cancelled && !lesson.isSubstitutedSubject;

/** Every lesson of the week of `monday` that takes place, with its date. */
function occurrencesOfWeek(
  monday: Date,
  schedule: OccurrenceSchedule,
): LessonOccurrence[] {
  const weekStart = isoDate(monday);
  const substitutions = schedule.substitutionsOfWeek(weekStart);
  return lessonsOfWeek(schedule, weekStart, substitutions)
    .filter(tookPlace)
    .map((lesson) => ({
      lessonId: scheduledLessonId(lesson),
      date: isoDate(addDays(monday, lesson.day - 1)),
      lesson,
      firstSlot: Number(lesson.slot),
      lastSlot: lessonLastSlot(lesson),
    }))
    .filter(({ date }) => !holidayOn(schedule.holidays, date));
}

function hasStarted(
  { date, lesson }: LessonOccurrence,
  schedule: OccurrenceSchedule,
  now: Date,
): boolean {
  const today = isoDate(now);
  if (date !== today) return date < today;
  return (
    lessonMinutes(timesOn(schedule, date), lesson).start <= minutesOfDay(now)
  );
}

const latestFirst = (a: LessonOccurrence, b: LessonOccurrence) =>
  b.date.localeCompare(a.date) || b.firstSlot - a.firstSlot;

/**
 * The subject's lessons of the last `weeks` weeks that have started by `now`,
 * the latest first: the lessons a note is most likely from, also one brought
 * home from class and written up days later.
 */
export function recentOccurrences(
  schedule: OccurrenceSchedule,
  subject: LessonSubject,
  now: Date,
  weeks: number,
): LessonOccurrence[] {
  const thisMonday = mondayOf(now);
  return Array.from({ length: weeks }, (_, week) =>
    occurrencesOfWeek(addDays(thisMonday, -7 * week), schedule),
  )
    .flat()
    .filter(
      (occurrence) =>
        isLessonOf(occurrence.lesson, subject) &&
        hasStarted(occurrence, schedule, now),
    )
    .sort(latestFirst);
}

/**
 * The subject's next lesson that has yet to start, at most `weeks` weeks after
 * this one: what a note on something still to come is about.
 */
export function nextOccurrence(
  schedule: OccurrenceSchedule,
  subject: LessonSubject,
  now: Date,
  weeks: number,
): LessonOccurrence | null {
  const thisMonday = mondayOf(now);
  for (let week = 0; week <= weeks; week++) {
    const next = occurrencesOfWeek(addDays(thisMonday, 7 * week), schedule)
      .filter(
        (occurrence) =>
          isLessonOf(occurrence.lesson, subject) &&
          !hasStarted(occurrence, schedule, now),
      )
      .sort(latestFirst)
      .at(-1);
    if (next) return next;
  }
  return null;
}

/**
 * The lesson that is on now, or else the last one today that has started:
 * where a note written right now most likely comes from. None before the
 * first lesson of the day.
 */
export function currentOccurrence(
  schedule: OccurrenceSchedule,
  now: Date,
  subject?: LessonSubject,
): LessonOccurrence | null {
  const today = isoDate(now);
  const started = occurrencesOfWeek(mondayOf(now), schedule)
    .filter(
      (occurrence) =>
        occurrence.date === today &&
        !occurrence.lesson.isDalton &&
        !!occurrence.lesson.subjectId &&
        (!subject || isLessonOf(occurrence.lesson, subject)) &&
        hasStarted(occurrence, schedule, now),
    )
    .sort(latestFirst);
  return started[0] ?? null;
}

/** Whether two links name the same occurrence of a lesson. */
export function isSameLesson(
  a: NoteLesson | null | undefined,
  b: NoteLesson | null | undefined,
): boolean {
  return !!a && !!b && a.lessonId === b.lessonId && a.date === b.date;
}

/**
 * Names one time a weekly lesson takes place by its week: once a note is
 * written about it, a change can still move it to another day of the week.
 */
export const lessonWeekKey = (lessonId: string, date: string): string =>
  `${lessonId}@${isoDate(mondayOf(parseIsoDate(date)))}`;

/** The key of the lesson a note is about, or null for a note about none. */
export const lessonWeekKeyOfNote = ({
  lessonId,
  lessonDate,
}: Pick<NoteSummary, 'lessonId' | 'lessonDate'>): string | null =>
  lessonId && lessonDate ? lessonWeekKey(lessonId, lessonDate) : null;

/** The day of a lesson link as a date at local midnight. */
export function lessonDay(lesson: Pick<NoteLesson, 'date'>): Date {
  return parseIsoDate(lesson.date);
}
