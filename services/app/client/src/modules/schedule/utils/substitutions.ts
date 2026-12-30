import type {
  Lesson,
  LessonChange,
  Schedule,
  ScheduleSubject,
  Substitution,
} from '@/modules/schedule/types';
import { takesPlaceIn } from './abWeeks';
import { findLessonSubject, scheduledLessonId } from './lesson';
import { abWeekOn, datesOfWeek, isInEffect } from './timetables';

const isSet = <T>(value: T | null | undefined | ''): value is T =>
  value !== null && value !== undefined && value !== '';

/** The lesson as its change turns it out, keeping the original to compare. */
export function changedLesson(original: Lesson, sub: LessonChange): Lesson {
  const merged: Lesson = { ...original, _original: original };
  if (isSet(sub.day)) merged.day = sub.day;
  if (isSet(sub.slot)) merged.slot = sub.slot;
  if (isSet(sub.duration)) merged.duration = sub.duration;
  if (isSet(sub.room)) merged.room = sub.room;
  if (sub.cancelled) merged.cancelled = true;
  if (isSet(sub.subject)) {
    merged.subject = sub.subject;
    merged.isSubstitutedSubject = true;
  }
  return merged;
}

/** The affected course, even when the viewer chose a different one. */
export function changedGroupLesson(
  original: Lesson,
  change: Substitution,
  subjects: readonly ScheduleSubject[],
): Lesson {
  const changed = changedLesson(original, change);
  if (change.courseId && !original.courseId) {
    const subject = findLessonSubject(original, subjects);
    changed.courseId = change.courseId;
    changed.courseName = subject?.courses?.find(
      (course) => course.id === change.courseId,
    )?.name;
  }
  return changed;
}

/*
 * A lesson carries at most one change a week. Should the server still hand
 * over several, the latest wins, so a lesson never shows up twice.
 */
function latestSubstitutionByLesson(
  subs: readonly Substitution[],
): Map<string, Substitution> {
  const byLesson = new Map<string, Substitution>();
  subs.forEach((sub) => {
    const current = byLesson.get(sub.lessonId);
    if (!current || sub.createdAt >= current.createdAt) {
      byLesson.set(sub.lessonId, sub);
    }
  });
  return byLesson;
}

/**
 * The lessons of the week starting on `monday` as the timetable of each day
 * has them, without those of the other of A and B weeks and with the week's
 * changes applied; each keeps its original.
 */
export function lessonsOfWeek(
  schedule: Pick<Schedule, 'timetables' | 'lessons' | 'abWeeks'>,
  monday: string,
  subs: readonly Substitution[],
): Lesson[] {
  const days = new Map(
    [...datesOfWeek(monday)].map(([day, date]) => [
      day,
      { date, abWeek: abWeekOn(schedule, date) },
    ]),
  );
  const substitutionByLesson = latestSubstitutionByLesson(subs);
  return schedule.lessons
    .filter((lesson) => {
      const day = days.get(lesson.day);
      return (
        !!day &&
        isInEffect(lesson, day.date) &&
        takesPlaceIn(lesson, day.abWeek)
      );
    })
    .map((original) => {
      const sub = substitutionByLesson.get(scheduledLessonId(original));
      const applies =
        sub && (!sub.courseId || sub.courseId === original.courseId);
      return applies
        ? changedLesson(original, sub)
        : { ...original, _original: original };
    });
}
