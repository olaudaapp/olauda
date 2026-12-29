import { describe, expect, it } from 'vitest';
import type { Timetable } from '@/modules/schedule/types';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import {
  firstDayOf,
  formatStartDay,
  hasPastDays,
  likelyStart,
  startRangeAfter,
  startRangeOf,
  suggestedStart,
} from './timetableStart';

const TODAY = '2026-12-02';

const timetable = (
  id: string,
  startsOn: string | null,
  createdOn = '2026-08-31',
): Timetable => ({
  ...scheduleOfGroup(null).timetables[0]!,
  id,
  startsOn,
  createdOn,
});

const first = timetable('first', null);
const second = timetable('second', '2026-11-05', '2026-11-02');
const third = timetable('third', '2027-02-08', '2026-12-01');
const schedule = { timetables: [first, second, third] };

describe('past days', () => {
  it('begin when a timetable started, or was entered if it is the first', () => {
    expect(firstDayOf(second)).toBe('2026-11-05');
    expect(firstDayOf(first)).toBe('2026-08-31');
  });

  it('are there from the day after a timetable was entered or started', () => {
    expect(hasPastDays(timetable('new', null, TODAY), TODAY)).toBe(false);
    expect(hasPastDays(timetable('new', null, '2026-12-01'), TODAY)).toBe(true);
    expect(hasPastDays(timetable('new', TODAY, '2026-11-20'), TODAY)).toBe(
      false,
    );
    expect(hasPastDays(second, TODAY)).toBe(true);
  });
});

describe('the day a new timetable starts on', () => {
  it('leaves the one before and the one after a day at least', () => {
    expect(startRangeAfter(schedule, second, TODAY)).toEqual({
      min: '2026-11-06',
      max: '2027-02-07',
    });
  });

  it('lies within reach of today', () => {
    expect(startRangeAfter({ timetables: [first] }, first, TODAY)).toEqual({
      min: '2024-11-30',
      max: '2027-12-03',
    });
  });

  it('can move between the neighbours of its timetable', () => {
    expect(startRangeOf(schedule, second, TODAY)).toMatchObject({
      max: '2027-02-07',
    });
    expect(startRangeOf(schedule, third, TODAY)).toMatchObject({
      min: '2026-11-06',
    });
  });

  it('is next Monday unless another timetable starts before', () => {
    const range = { min: '2026-11-06', max: '2027-02-07' };
    expect(suggestedStart(range, TODAY)).toBe('2026-12-07');
    expect(suggestedStart({ ...range, max: '2026-12-04' }, TODAY)).toBe(
      '2026-12-04',
    );
  });
});

describe('what a change most likely is', () => {
  it('is a correction within a timetable\u2019s first days', () => {
    expect(likelyStart(timetable('new', null, '2026-11-26'), TODAY)).toBe(
      'correction',
    );
    // Entered long before it started.
    expect(
      likelyStart(timetable('new', '2026-11-30', '2026-11-01'), TODAY),
    ).toBe('correction');
    expect(likelyStart(second, TODAY)).toBe('today');
  });
});

it('names the year of a day only where it is another one', () => {
  expect(formatStartDay('2026-12-07', TODAY, 'de')).toBe('7. Dezember');
  expect(formatStartDay('2027-02-08', TODAY, 'de')).toBe('8. Februar 2027');
});
