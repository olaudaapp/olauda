import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import {
  lessonMinutes,
  type MinuteRange,
} from '@/modules/schedule/utils/slotTimes';
import { SCHOOL_DAYS } from '@/modules/schedule/utils/weekday';
import { minutesSinceMidnight } from '@/common/utils/timeOfDay';

type TaglineLesson = Pick<
  Lesson,
  'day' | 'slot' | 'cancelled' | 'outsideCourseSelection'
> & {
  duration?: number | null;
};

export function isWeekdayMorning(now: Date) {
  return (
    SCHOOL_DAYS.includes(now.getDay()) &&
    now.getHours() >= 5 &&
    now.getHours() < 8
  );
}

export function taglineSchedule(
  lessons: readonly TaglineLesson[],
  config: ScheduleConfig,
  now: Date,
) {
  const spans = new Map<number, MinuteRange>();
  for (const lesson of lessons) {
    if (lesson.cancelled || lesson.outsideCourseSelection) continue;
    const { start, end } = lessonMinutes(config, lesson);
    const span = spans.get(lesson.day);
    spans.set(lesson.day, {
      start: Math.min(span?.start ?? start, start),
      end: Math.max(span?.end ?? end, end),
    });
  }

  let longestDay: number | null = null;
  let longestMinutes = 0;
  for (const day of SCHOOL_DAYS) {
    const span = spans.get(day);
    if (span && span.end - span.start > longestMinutes) {
      longestMinutes = span.end - span.start;
      longestDay = day;
    }
  }

  const start = minutesSinceMidnight(config.startTime);
  const hour = Math.round(start / 60);
  const earlyHour =
    isWeekdayMorning(now) &&
    spans.get(now.getDay())?.start === start &&
    hour >= 7 &&
    hour <= 9
      ? hour
      : null;
  return { longestDay, earlyHour };
}
