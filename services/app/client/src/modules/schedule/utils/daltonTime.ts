import { minutesOfDay } from '@/common/utils/timeOfDay';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { DALTON_SUBJECT_KEY } from '@/modules/courses/types';
import { lessonLastSlot, type SlotRange } from './lesson';
import { slotRangeMinutes, type MinuteRange } from './slotTimes';
import { daysSinceMonday } from './weekday';

/** How long before Dalton starts it already counts as coming up. */
const DALTON_LEAD_MINUTES = 5;

/** Back-to-back Dalton lessons of one day, as the member spends them. */
export interface DaltonTime extends SlotRange, MinuteRange {
  day: number;
  hasStarted: boolean;
  /** Until Dalton starts, and once it has, until it ends. */
  minutesLeft: number;
}

/** Whether a lesson is Dalton this week, after any change of its subject. */
function isDaltonLesson(lesson: Lesson): boolean {
  return lesson.isSubstitutedSubject
    ? lesson.subject === DALTON_SUBJECT_KEY
    : lesson.isDalton;
}

function slotsOverlap(a: Lesson, b: Lesson): boolean {
  return a.slot <= lessonLastSlot(b) && b.slot <= lessonLastSlot(a);
}

/** Lessons in consecutive slots merge, so the time spans the break between them. */
function mergeConsecutive(lessons: readonly Lesson[]): SlotRange[] {
  const ranges: SlotRange[] = [];
  lessons
    .toSorted((a, b) => a.slot - b.slot)
    .forEach((lesson) => {
      const last = ranges.at(-1);
      if (last && lesson.slot <= last.lastSlot + 1) {
        last.lastSlot = Math.max(last.lastSlot, lessonLastSlot(lesson));
      } else {
        ranges.push({
          firstSlot: lesson.slot,
          lastSlot: lessonLastSlot(lesson),
        });
      }
    });
  return ranges;
}

/**
 * The Dalton time of today that is coming up or running at `now`. A member
 * with one of their own courses in the same slots goes there instead; a
 * lesson that only belongs to the whole group or subject is no such reason.
 */
export function daltonTimeAt(
  lessons: readonly Lesson[],
  config: ScheduleConfig,
  takenCourseIds: ReadonlySet<string>,
  now: Date,
): DaltonTime | null {
  const day = daysSinceMonday(now) + 1;
  const today = lessons.filter(
    (lesson) => lesson.day === day && !lesson.cancelled,
  );
  const ownCourseLessons = today.filter(
    (lesson) =>
      !isDaltonLesson(lesson) &&
      !!lesson.courseId &&
      takenCourseIds.has(lesson.courseId),
  );
  const daltonLessons = today.filter(
    (lesson) =>
      isDaltonLesson(lesson) &&
      !ownCourseLessons.some((own) => slotsOverlap(own, lesson)),
  );

  const nowMinutes = minutesOfDay(now);
  for (const range of mergeConsecutive(daltonLessons)) {
    const { start, end } = slotRangeMinutes(
      config,
      day,
      range.firstSlot,
      range.lastSlot,
    );
    if (nowMinutes >= start - DALTON_LEAD_MINUTES && nowMinutes < end) {
      const hasStarted = nowMinutes >= start;
      return {
        day,
        ...range,
        start,
        end,
        hasStarted,
        minutesLeft: (hasStarted ? end : start) - nowMinutes,
      };
    }
  }
  return null;
}
