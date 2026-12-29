import { minutesOfDay } from '@/common/utils/timeOfDay';
import type { Lesson, Schedule, Substitution } from '@/modules/schedule/types';
import {
  lessonLastSlot,
  scheduledLessonId,
} from '@/modules/schedule/utils/lesson';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import { timesOn } from '@/modules/schedule/utils/timetables';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';
import type { NoteLesson } from '@/modules/notes/types';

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
    }));
}

const latestFirst = (a: LessonOccurrence, b: LessonOccurrence) =>
  b.date.localeCompare(a.date) || b.firstSlot - a.firstSlot;

/**
 * The subject's lessons that took place in the last `weeks` weeks up to
 * today, the latest first: the lessons a note is most likely from.
 */
export function recentOccurrences(
  schedule: OccurrenceSchedule,
  subject: LessonSubject,
  today: Date,
  weeks: number,
): LessonOccurrence[] {
  const todayKey = isoDate(today);
  const thisMonday = mondayOf(today);
  const occurrences: LessonOccurrence[] = [];
  for (let week = 0; week < weeks; week++) {
    const monday = addDays(thisMonday, -7 * week);
    for (const occurrence of occurrencesOfWeek(monday, schedule)) {
      if (
        occurrence.date <= todayKey &&
        isLessonOf(occurrence.lesson, subject)
      ) {
        occurrences.push(occurrence);
      }
    }
  }
  return occurrences.sort(latestFirst);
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
  const todayKey = isoDate(now);
  const minutesNow = minutesOfDay(now);
  const started = occurrencesOfWeek(mondayOf(now), schedule)
    .filter(
      (occurrence) =>
        occurrence.date === todayKey &&
        !occurrence.lesson.isDalton &&
        !!occurrence.lesson.subjectId &&
        (!subject || isLessonOf(occurrence.lesson, subject)) &&
        lessonMinutes(timesOn(schedule, todayKey), occurrence.lesson).start <=
          minutesNow,
    )
    .sort(latestFirst);
  return started[0] ?? null;
}

/**
 * The subject's latest lesson in the last `weeks` weeks that has started by
 * `now`: the best guess for notes brought home from class, which are often
 * written up days later. None when the subject had no lesson that long.
 */
export function latestStartedOccurrence(
  schedule: OccurrenceSchedule,
  subject: LessonSubject,
  now: Date,
  weeks: number,
): LessonOccurrence | null {
  const todayKey = isoDate(now);
  const minutesNow = minutesOfDay(now);
  return (
    recentOccurrences(schedule, subject, now, weeks).find(
      (occurrence) =>
        occurrence.date < todayKey ||
        lessonMinutes(timesOn(schedule, todayKey), occurrence.lesson).start <=
          minutesNow,
    ) ?? null
  );
}

/** Whether two links name the same occurrence of a lesson. */
export function isSameLesson(
  a: NoteLesson | null | undefined,
  b: NoteLesson | null | undefined,
): boolean {
  return !!a && !!b && a.lessonId === b.lessonId && a.date === b.date;
}

/** The day of a lesson link as a date at local midnight. */
export function lessonDay(lesson: Pick<NoteLesson, 'date'>): Date {
  return parseIsoDate(lesson.date);
}
