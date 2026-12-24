import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import { isSchoolMorning, taglineSchedule } from './taglines';

const monday = new Date(2024, 0, 1, 6);
const first = { day: 1, slot: 1 };
const config = DEFAULT_SCHEDULE_CONFIG;

describe('schedule taglines', () => {
  it('measures the span including breaks, gaps and multi-period lessons', () => {
    const lessons = [
      { day: 1, slot: 4 },
      first,
      { day: 2, slot: 3, duration: 4 },
      { day: 3, slot: 1, duration: 7, cancelled: true },
      { day: 4, slot: 1, duration: 8, outsideCourseSelection: true },
    ];
    expect(taglineSchedule(lessons, config, monday).longestDay).toBe(1);
    expect(
      taglineSchedule(
        lessons,
        { ...config, dayBreaks: { 2: { 4: 15 } } },
        monday,
      ).longestDay,
    ).toBe(2);
  });

  it('skips both lines in an empty week', () => {
    expect(taglineSchedule([], config, monday)).toEqual({
      longestDay: null,
      earlyHour: null,
    });
  });

  it.each([
    ['06:29', null],
    ['06:30', 7],
    ['07:45', 8],
    ['08:30', 9],
    ['09:30', null],
    ['11:00', null],
  ] as const)('rounds %s before checking the hour', (startTime, hour) => {
    expect(
      taglineSchedule([first], { ...config, startTime }, monday).earlyHour,
    ).toBe(hour);
  });

  it('skips a late start even if the second period rounds to nine', () => {
    const lessons = [
      { ...first, cancelled: true },
      { ...first, slot: 2 },
      { day: 2, slot: 1 },
    ];
    expect(taglineSchedule(lessons, config, monday).earlyHour).toBeNull();
  });

  it.each([
    [1, 4, null],
    [1, 5, 8],
    [1, 8, null],
    [6, 6, 8],
  ] as const)(
    'checks the morning window on day %i at %i',
    (day, hour, expected) => {
      expect(
        taglineSchedule(
          [{ day, slot: 1 }],
          config,
          new Date(2024, 0, day, hour),
        ).earlyHour,
      ).toBe(expected);
    },
  );

  it('greets the morning of a school day only', () => {
    const saturday = new Date(2024, 0, 6, 6);
    expect(isSchoolMorning(monday, [1, 2, 3, 4, 5])).toBe(true);
    expect(isSchoolMorning(saturday, [1, 2, 3, 4, 5])).toBe(false);
    expect(isSchoolMorning(saturday, [1, 2, 6])).toBe(true);
  });
});
