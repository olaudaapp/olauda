import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from './slotTimes';
import { replacedDetails, upcomingChanges } from './scheduleChanges';

// Monday; the default config starts at 08:00 with 45-minute lessons.
const WEEK_START = new Date(2024, 0, 1);
const everyDay = () => DEFAULT_SCHEDULE_CONFIG;

function lesson(id: string, extra: Partial<Lesson> = {}): Lesson {
  const base: Lesson = {
    id,
    day: 1,
    slot: 1,
    duration: 1,
    room: 'A1',
    isDalton: false,
  };
  return { ...base, _original: base, ...extra };
}

const ids = (lessons: Lesson[]) => lessons.map(({ id }) => id);

describe('upcomingChanges', () => {
  it('keeps only lessons whose change makes a difference', () => {
    const lessons = [
      lesson('same'),
      lesson('room', { room: 'B2' }),
      lesson('cancelled', { cancelled: true }),
      lesson('subject', { isSubstitutedSubject: true }),
      lesson('day', { day: 2 }),
      lesson('period', {
        day: 2,
        slot: 3,
        _original: lesson('period', { day: 2 }),
      }),
      lesson('longer', {
        day: 3,
        duration: 2,
        _original: lesson('longer', { day: 3 }),
      }),
      { ...lesson('plain', { room: 'B2' }), _original: undefined },
    ];
    const now = new Date(2024, 0, 1, 7);
    expect(ids(upcomingChanges(lessons, everyDay, WEEK_START, now))).toEqual([
      'room',
      'cancelled',
      'subject',
      'day',
      'period',
      'longer',
    ]);
  });

  it('leaves out changes of courses the member does not take', () => {
    const lessons = [
      lesson('own', { cancelled: true }),
      lesson('other', { cancelled: true, outsideCourseSelection: true }),
    ];
    const now = new Date(2024, 0, 1, 7);
    expect(ids(upcomingChanges(lessons, everyDay, WEEK_START, now))).toEqual([
      'own',
    ]);
  });

  it('leaves out changes of lessons that have ended', () => {
    const lessons = [
      lesson('monday', { day: 1, cancelled: true }),
      lesson('tuesday-first', { day: 2, slot: 1, cancelled: true }),
      lesson('tuesday-second', { day: 2, slot: 2, cancelled: true }),
      lesson('wednesday', { day: 3, cancelled: true }),
    ];
    // Tuesday 08:50: the first lesson ended at 08:45, the second still runs.
    const now = new Date(2024, 0, 2, 8, 50);
    expect(ids(upcomingChanges(lessons, everyDay, WEEK_START, now))).toEqual([
      'tuesday-second',
      'wednesday',
    ]);
  });

  it('lists a later week in full, earliest first', () => {
    const lessons = [
      lesson('friday', { day: 5, cancelled: true }),
      lesson('monday', { day: 1, cancelled: true }),
    ];
    const lastSunday = new Date(2023, 11, 31, 12);
    expect(
      ids(upcomingChanges(lessons, everyDay, WEEK_START, lastSunday)),
    ).toEqual(['monday', 'friday']);
  });
});

describe('replacedDetails', () => {
  const labels = [
    ({ day }: Lesson) => `day ${day}`,
    ({ slot }: Lesson) => `period ${slot}`,
  ];

  it('names only what is different, as it was', () => {
    const original = lesson('moved');
    expect(replacedDetails({ ...original, day: 3 }, original, labels)).toBe(
      'day 1',
    );
    expect(
      replacedDetails({ ...original, day: 3, slot: 4 }, original, labels),
    ).toBe('day 1, period 1');
    expect(replacedDetails({ ...original, room: 'B2' }, original, labels)).toBe(
      '',
    );
  });
});
