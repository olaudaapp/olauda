import { describe, expect, it } from 'vitest';
import { isoDate } from '@/modules/schedule/utils/weekday';
import {
  currentLessonOrGap,
  greetingGroupsOf,
  greetingSourceOf,
  homeMomentOf,
  type HomeDay,
  type HomeFacts,
} from './moments';

const at = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** 08:00–09:30, a break, 09:50–11:20, a free period, 12:10–13:40. */
const LESSONS = [
  { start: at('08:00'), end: at('09:30') },
  { start: at('09:50'), end: at('11:20') },
  { start: at('12:10'), end: at('13:40') },
];

const school = (date: string): HomeDay => ({
  date,
  hasSchool: true,
  lessons: LESSONS,
});
const free = (date: string): HomeDay => ({
  date,
  hasSchool: false,
  lessons: [],
});

const weekend = {
  start: '2026-11-14',
  end: '2026-11-15',
  dayCount: 2,
  schoolDaysOff: 0,
};
const holidays = {
  start: '2026-12-23',
  end: '2027-01-03',
  dayCount: 12,
  schoolDaysOff: 8,
};

/** An ordinary Wednesday between two school days. */
function factsAt(time: string, overrides: Partial<HomeFacts> = {}): HomeFacts {
  const now = new Date(`2026-11-11T${time}:00`);
  return {
    now,
    hasTimetable: true,
    timetableFailed: false,
    knowsOwnLessons: true,
    today: school('2026-11-11'),
    tomorrow: school('2026-11-12'),
    freeDays: null,
    freeDaysFromTomorrow: null,
    exam: null,
    examDone: false,
    isDalton: false,
    lastVisit: null,
    hasNewTasks: false,
    needsSetup: false,
    isAlone: false,
    ...overrides,
  };
}

const onDay = (iso: string, overrides: Partial<HomeFacts>): HomeFacts => {
  const now = new Date(iso);
  return factsAt('12:00', { now, today: school(isoDate(now)), ...overrides });
};

const kindOf = (facts: HomeFacts) => homeMomentOf(facts).kind;
const modulesOf = (facts: HomeFacts) =>
  homeMomentOf(facts).modules.map(({ kind }) => kind);

describe('homeMomentOf', () => {
  it.each([
    ['01:00', 'night'],
    ['06:30', 'morning'],
    ['08:00', 'lesson'],
    ['09:35', 'break'],
    ['11:30', 'free_period'],
    ['13:39', 'lesson'],
    ['13:40', 'afternoon'],
    ['18:00', 'evening'],
    ['22:00', 'night'],
  ] as const)('follows a school day at %s', (time, kind) => {
    expect(kindOf(factsAt(time))).toBe(kind);
  });

  it('knows Dalton lessons', () => {
    expect(kindOf(factsAt('10:00', { isDalton: true }))).toBe('dalton');
  });

  describe('in the holidays', () => {
    const inHolidays = (iso: string, overrides: Partial<HomeFacts> = {}) =>
      onDay(iso, {
        today: free(iso.slice(0, 10)),
        tomorrow: free('2026-12-25'),
        freeDays: holidays,
        freeDaysFromTomorrow: holidays,
        ...overrides,
      });

    it('hides the schedule', () => {
      const facts = inHolidays('2026-12-24T11:00:00');
      expect(kindOf(facts)).toBe('holidays');
      expect(modulesOf(facts)).toEqual(['tasks']);
    });

    it('brings the exam that waits right after them', () => {
      expect(
        modulesOf(
          inHolidays('2026-12-24T11:00:00', {
            exam: { id: 'exam', date: '2027-01-12' },
          }),
        ),
      ).toEqual(['exam', 'tasks']);
      expect(
        modulesOf(
          inHolidays('2026-12-24T11:00:00', {
            exam: { id: 'exam', date: '2027-02-12' },
          }),
        ),
      ).toEqual(['tasks']);
    });

    it('is not there yet on the evening before', () => {
      const facts = onDay('2026-12-22T23:59:00', {
        tomorrow: free('2026-12-23'),
        freeDaysFromTomorrow: holidays,
      });
      expect(kindOf(facts)).toBe('holidays_start');
    });

    it('is over on the last day', () => {
      const facts = inHolidays('2027-01-03T11:00:00', {
        tomorrow: school('2027-01-04'),
        freeDaysFromTomorrow: null,
      });
      expect(kindOf(facts)).toBe('holidays_end');
      expect(modulesOf(facts)).toContain('day');
    });
  });

  describe('around an exam', () => {
    const tomorrow = { id: 'exam', date: '2026-11-12' };
    const today = { id: 'exam', date: '2026-11-11' };

    it.each([
      ['10:00', 'lesson'],
      ['14:00', 'exam_eve'],
      ['23:30', 'exam_night'],
    ] as const)('leads up to it at %s the day before', (time, kind) => {
      expect(kindOf(factsAt(time, { exam: tomorrow }))).toBe(kind);
    });

    it('still counts the early morning as the night before', () => {
      expect(kindOf(factsAt('02:00', { exam: today }))).toBe('exam_night');
      expect(kindOf(factsAt('06:00', { exam: today }))).toBe('exam_day');
    });

    it('never lists the exam among the tasks as well', () => {
      const { modules } = homeMomentOf(factsAt('15:00', { exam: tomorrow }));
      expect(modules[0]).toEqual({
        kind: 'exam',
        examId: 'exam',
        withNotes: true,
      });
      expect(modules).toContainEqual(
        expect.objectContaining({ kind: 'tasks', excludedId: 'exam' }),
      );
    });

    it('brings notes to review only where it is the focus', () => {
      const exam = { id: 'exam', date: '2026-11-17' };
      const { modules } = homeMomentOf(factsAt('15:00', { exam }));
      expect(modules).toContainEqual({
        kind: 'exam',
        examId: 'exam',
        withNotes: false,
      });
    });

    it('goes ahead of the tasks only once it is close', () => {
      const inDays = (date: string) =>
        modulesOf(factsAt('15:00', { exam: { id: 'exam', date } }));
      expect(inDays('2026-11-13').slice(0, 2)).toEqual(['exam', 'tasks']);
      expect(inDays('2026-11-17').slice(0, 2)).toEqual(['tasks', 'exam']);
      expect(inDays('2026-12-01')).not.toContain('exam');
    });
  });

  it('turns from the weekend to the week on its last evening', () => {
    const sunday = (time: string) =>
      onDay(`2026-11-15T${time}:00`, {
        today: free('2026-11-15'),
        tomorrow: school('2026-11-16'),
        freeDays: weekend,
      });
    expect(kindOf(sunday('12:00'))).toBe('weekend');
    expect(kindOf(sunday('19:00'))).toBe('week_ahead');
    expect(modulesOf(sunday('19:00'))).toEqual(['tasks', 'day', 'week']);
  });

  it('starts the weekend after the last lesson before it', () => {
    const friday = (time: string) =>
      onDay(`2026-11-13T${time}:00`, {
        tomorrow: free('2026-11-14'),
        freeDaysFromTomorrow: weekend,
      });
    expect(kindOf(friday('10:00'))).toBe('lesson');
    expect(kindOf(friday('15:00'))).toBe('weekend');
    expect(kindOf(friday('23:30'))).toBe('weekend');
  });

  it('takes a day without lessons as a day off', () => {
    expect(kindOf(factsAt('10:00', { today: free('2026-11-11') }))).toBe(
      'day_off',
    );
  });

  describe('after a long time away', () => {
    const lastVisit = new Date('2026-10-20T10:00:00');

    it('starts with what is new', () => {
      const facts = factsAt('15:00', { lastVisit, hasNewTasks: true });
      expect(kindOf(facts)).toBe('welcome_back');
      expect(modulesOf(facts)).toEqual(['new_tasks', 'notes', 'next_lesson']);
    });

    it('still puts school first', () => {
      expect(kindOf(factsAt('10:00', { lastVisit }))).toBe('lesson');
      expect(
        kindOf(
          factsAt('15:00', {
            lastVisit,
            exam: { id: 'exam', date: '2026-11-12' },
          }),
        ),
      ).toBe('exam_eve');
    });

    it('does not count a few days', () => {
      expect(
        kindOf(
          factsAt('15:00', { lastVisit: new Date('2026-11-08T10:00:00') }),
        ),
      ).toBe('afternoon');
    });
  });

  describe('without a timetable', () => {
    const evening = (overrides: Partial<HomeFacts> = {}) =>
      factsAt('19:00', {
        hasTimetable: false,
        today: { ...school('2026-11-11'), lessons: [] },
        tomorrow: { ...school('2026-11-12'), lessons: [] },
        exam: { id: 'exam', date: '2026-11-15' },
        ...overrides,
      });

    it('always lists tasks', () => {
      const { modules } = homeMomentOf(evening());
      expect(modules.map(({ kind }) => kind)).toEqual(['tasks', 'exam']);
      expect(modules[0]).toMatchObject({ onlyDue: false });
    });

    it('offers to load it again only if that failed', () => {
      expect(modulesOf(evening({ timetableFailed: true }))).toEqual([
        'tasks',
        'exam',
        'next_lesson',
      ]);
    });
  });

  describe('in a group that is not set up yet', () => {
    const inHolidays = {
      hasTimetable: false,
      needsSetup: true,
      today: free('2026-12-24'),
      tomorrow: free('2026-12-25'),
      freeDays: holidays,
      freeDaysFromTomorrow: holidays,
    };

    it('starts with the setup while the member is alone, even in the holidays', () => {
      const isAlone = true;
      expect(
        modulesOf(factsAt('19:00', { needsSetup: true, isAlone })),
      ).toEqual(['setup', 'tasks', 'day']);
      expect(
        modulesOf(onDay('2026-12-24T11:00:00', { ...inHolidays, isAlone })),
      ).toEqual(['setup', 'tasks']);
    });

    it('keeps the setup below the rest once others are there, and out of the holidays', () => {
      const facts = factsAt('19:00', {
        hasTimetable: false,
        needsSetup: true,
        today: { ...school('2026-11-11'), lessons: [] },
        tomorrow: { ...school('2026-11-12'), lessons: [] },
      });
      expect(modulesOf(facts)).toEqual(['tasks', 'setup']);
      expect(modulesOf(onDay('2026-12-24T11:00:00', inHolidays))).toEqual([
        'tasks',
      ]);
    });
  });

  describe('without knowing when school ends', () => {
    const noTimetable = {
      hasTimetable: false,
      today: { ...school('2026-11-11'), lessons: [] },
      tomorrow: { ...school('2026-11-12'), lessons: [] },
    };

    it.each([
      ['06:30', 'any_time'],
      ['10:00', 'any_time'],
      ['14:00', 'any_time'],
      ['17:59', 'any_time'],
      ['18:00', 'evening'],
      ['23:00', 'night'],
    ] as const)('claims nothing about school at %s', (time, kind) => {
      const facts = factsAt(time, noTimetable);
      expect(kindOf(facts)).toBe(kind);
      if (kind === 'any_time') {
        expect(greetingGroupsOf(kind, facts)).toEqual([]);
      }
    });

    it('starts neither weekend nor holidays while school may be on', () => {
      for (const freeDaysFromTomorrow of [weekend, holidays]) {
        const facts = {
          ...noTimetable,
          tomorrow: free('2026-11-12'),
          freeDaysFromTomorrow,
        };
        expect(kindOf(factsAt('15:00', facts))).toBe('any_time');
        expect(kindOf(factsAt('18:00', facts))).not.toBe('any_time');
      }
    });

    it('still turns to an exam the next day in the afternoon', () => {
      const exam = { id: 'exam', date: '2026-11-12' };
      expect(kindOf(factsAt('10:00', { ...noTimetable, exam }))).toBe(
        'any_time',
      );
      expect(kindOf(factsAt('14:00', { ...noTimetable, exam }))).toBe(
        'exam_eve',
      );
    });

    it('takes no lesson as attended before the courses are picked', () => {
      const facts = (time: string) => factsAt(time, { knowsOwnLessons: false });
      expect(kindOf(facts('08:30'))).toBe('any_time');
      expect(kindOf(facts('11:30'))).toBe('any_time');
      expect(kindOf(facts('13:40'))).toBe('afternoon');
    });
  });

  it('never fills the page', () => {
    const exam = { id: 'exam', date: '2026-11-13' };
    for (let hour = 0; hour < 24; hour++) {
      const time = `${String(hour).padStart(2, '0')}:30`;
      const { modules } = homeMomentOf(factsAt(time, { exam }));
      expect(modules.length, time).toBeGreaterThan(0);
      expect(modules.length, time).toBeLessThanOrEqual(3);
    }
  });
});

describe('currentLessonOrGap', () => {
  const now = (time: string) => new Date(`2026-11-11T${time}:00`);
  const day = school('2026-11-11');

  it('gives the lesson or the gap until the next one', () => {
    expect(currentLessonOrGap(day, now('08:30'))).toEqual({
      start: at('08:00'),
      end: at('09:30'),
      isLesson: true,
    });
    expect(currentLessonOrGap(day, now('09:30'))).toEqual({
      start: at('09:30'),
      end: at('09:50'),
      isLesson: false,
    });
  });

  it('gives none outside of school', () => {
    expect(currentLessonOrGap(day, now('07:00'))).toBeNull();
    expect(currentLessonOrGap(day, now('14:00'))).toBeNull();
  });
});

describe('greetingGroupsOf', () => {
  it('has no lines of its own for a lesson', () => {
    expect(greetingGroupsOf('lesson', factsAt('08:30'))).toEqual([]);
    expect(greetingGroupsOf('dalton', factsAt('08:30'))).toEqual([]);
  });

  it('puts the last morning before the holidays above all else', () => {
    const facts = factsAt('07:00', { freeDaysFromTomorrow: holidays });
    expect(greetingGroupsOf('morning', facts)).toEqual(['last_day']);
  });

  it('speaks of an exam that is over', () => {
    expect(
      greetingGroupsOf('afternoon', factsAt('15:00', { examDone: true })),
    ).toEqual(['exam_done']);
  });
});

describe('greetingSourceOf', () => {
  it('mixes both, by how much the moment has to say', () => {
    expect(greetingSourceOf('morning', () => 0.4)).toBe('moment');
    expect(greetingSourceOf('morning', () => 0.6)).toBe('taglines');
    expect(greetingSourceOf('afternoon', () => 0.4)).toBe('taglines');
  });

  it('picks only taglines during a lesson', () => {
    expect(greetingSourceOf('lesson', () => 0)).toBe('taglines');
    expect(greetingSourceOf('dalton', () => 0)).toBe('taglines');
  });

  it('says nothing until an exam is over', () => {
    expect(greetingSourceOf('exam_day', () => 0)).toBeNull();
  });
});
