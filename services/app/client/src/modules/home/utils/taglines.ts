import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import {
  lessonMinutes,
  type MinuteRange,
} from '@/modules/schedule/utils/slotTimes';
import { weekdayOf } from '@/modules/schedule/utils/weekday';
import { minutesSinceMidnight } from '@/common/utils/timeOfDay';

type TaglineLesson = Pick<
  Lesson,
  'day' | 'slot' | 'cancelled' | 'outsideCourseSelection'
> & {
  duration?: number | null;
};

const isEarlyMorning = (now: Date) => now.getHours() >= 5 && now.getHours() < 8;

export const isSchoolMorning = (now: Date, schoolDays: readonly number[]) =>
  schoolDays.includes(weekdayOf(now)) && isEarlyMorning(now);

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
  for (const [day, { start, end }] of [...spans].sort(([a], [b]) => a - b)) {
    if (end - start > longestMinutes) {
      longestMinutes = end - start;
      longestDay = day;
    }
  }

  const start = minutesSinceMidnight(config.startTime);
  const hour = Math.round(start / 60);
  const earlyHour =
    isEarlyMorning(now) &&
    spans.get(weekdayOf(now))?.start === start &&
    hour >= 7 &&
    hour <= 9
      ? hour
      : null;
  return { longestDay, earlyHour };
}
