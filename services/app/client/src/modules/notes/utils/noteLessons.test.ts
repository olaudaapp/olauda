import { describe, expect, it } from 'vitest';
import type {
  AbWeeks,
  Holiday,
  Lesson,
  Substitution,
} from '@/modules/schedule/types';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import {
  currentOccurrence,
  isSameLesson,
  lessonWeekKey,
  lessonWeekKeyOfNote,
  nextOccurrence,
  recentOccurrences,
  type OccurrenceSchedule,
} from './noteLessons';

function lesson(overrides: Partial<Lesson>): Lesson {
  return {
    id: crypto.randomUUID(),
    day: 1,
    slot: 1,
    duration: 1,
    isDalton: false,
    subjectId: 'math',
    ...overrides,
  };
}

function change(overrides: Partial<Substitution>): Substitution {
  return {
    id: crypto.randomUUID(),
    lessonId: '',
    weekStart: '2026-11-23',
    cancelled: false,
    createdAt: '2026-11-20T10:00:00Z',
    ...overrides,
  };
}

const schedule = (
  lessons: Lesson[],
  changes: Substitution[] = [],
  abWeeks: AbWeeks | null = null,
  holidays: Holiday[] = [],
): OccurrenceSchedule => ({
  ...scheduleOfGroup(null),
  timetables: scheduleOfGroup(null).timetables.map((timetable) => ({
    ...timetable,
    hasAbWeeks: abWeeks !== null,
  })),
  lessons,
  abWeeks,
  substitutionsOfWeek: (weekStart) =>
    changes.filter((sub) => sub.weekStart === weekStart),
  holidays,
});

const math = { subjectId: 'math', courseId: null };
const named = (occurrence: { lessonId: string; date: string } | null) =>
  occurrence && `${occurrence.lessonId} ${occurrence.date}`;

const holiday = (startDate: string, endDate = startDate): Holiday => ({
  name: { de: '', en: '', es: '', fr: '', tr: '' },
  startDate,
  endDate,
  kind: 'school',
  addedByGroup: false,
});

// Wednesday, 25 November 2026, 10:00. The default day starts at 8:00 with
// 45 minutes a period and no breaks, so period 3 runs 9:30 to 10:15.
const NOW = new Date(2026, 10, 25, 10, 0);

describe('recentOccurrences', () => {
  it('lists the subject’s lessons that have started, the latest first', () => {
    const monday = lesson({ id: 'mon', day: 1, slot: 2 });
    const wednesday = lesson({ id: 'wed', day: 3, slot: 3 });
    const friday = lesson({ id: 'fri', day: 5, slot: 1 });
    const other = lesson({ id: 'en', day: 2, subjectId: 'english' });

    const found = recentOccurrences(
      schedule([monday, wednesday, friday, other]),
      { subjectId: 'math', courseId: null },
      NOW,
      2,
    );

    expect(found.map(({ lessonId, date }) => `${lessonId} ${date}`)).toEqual([
      'wed 2026-11-25',
      'mon 2026-11-23',
      'fri 2026-11-20',
      'wed 2026-11-18',
      'mon 2026-11-16',
    ]);
  });

  it('leaves out today’s lesson until it starts', () => {
    const monday = lesson({ id: 'mon', day: 1 });
    const later = lesson({ id: 'later', day: 3, slot: 5 });

    expect(
      recentOccurrences(schedule([monday, later]), math, NOW, 1).map(named),
    ).toEqual(['mon 2026-11-23']);
  });

  it('leaves out days off', () => {
    const lessons = [
      lesson({ id: 'mon', day: 1 }),
      lesson({ id: 'tue', day: 2 }),
    ];
    const dayOff = holiday('2026-11-24');

    expect(
      recentOccurrences(
        schedule(lessons, [], null, [dayOff]),
        math,
        NOW,
        1,
      ).map(named),
    ).toEqual(['mon 2026-11-23']);
  });

  it('goes back over the weeks that had the lesson', () => {
    const found = recentOccurrences(
      schedule(
        [lesson({ id: 'lab', abWeek: 'B' })],
        [],
        [{ from: '2026-11-23', week: 'A' }],
      ),
      { subjectId: 'math', courseId: null },
      NOW,
      4,
    );

    expect(found.map(({ date }) => date)).toEqual(['2026-11-16', '2026-11-02']);
  });

  it('leaves out cancelled lessons and follows moved ones', () => {
    const moved = lesson({ id: 'moved', day: 4 });
    const cancelled = lesson({ id: 'cancelled', day: 1 });
    const changes = [
      change({ lessonId: 'moved', day: 2 }),
      change({ lessonId: 'cancelled', cancelled: true }),
    ];

    const found = recentOccurrences(
      schedule([moved, cancelled], changes),
      { subjectId: 'math', courseId: null },
      NOW,
      1,
    );

    expect(found.map(({ lessonId, date }) => `${lessonId} ${date}`)).toEqual([
      'moved 2026-11-24',
    ]);
  });

  it('narrows to the course but keeps lessons of the whole subject', () => {
    const own = lesson({ id: 'gk1', day: 1, courseId: 'gk1' });
    const otherCourse = lesson({ id: 'gk2', day: 2, courseId: 'gk2' });
    const whole = lesson({ id: 'whole', day: 3, slot: 1 });

    const found = recentOccurrences(
      schedule([own, otherCourse, whole]),
      { subjectId: 'math', courseId: 'gk1' },
      NOW,
      1,
    );

    expect(found.map(({ lessonId }) => lessonId)).toEqual(['whole', 'gk1']);
  });

  it('names a lesson split per course by the lesson the schedule holds', () => {
    const copy = lesson({ id: 'lesson_course', _originalId: 'lesson', day: 1 });
    const [found] = recentOccurrences(
      schedule([copy]),
      { subjectId: 'math', courseId: null },
      NOW,
      1,
    );
    expect(found?.lessonId).toBe('lesson');
  });
});

describe('currentOccurrence', () => {
  it('finds the lesson that is on now', () => {
    const on = lesson({ id: 'on', day: 3, slot: 3 });
    const earlier = lesson({ id: 'earlier', day: 3, slot: 1 });
    const later = lesson({ id: 'later', day: 3, slot: 5 });

    expect(
      currentOccurrence(schedule([earlier, on, later]), NOW)?.lessonId,
    ).toBe('on');
  });

  it('falls back to the last lesson today that has started', () => {
    const earlier = lesson({ id: 'earlier', day: 3, slot: 1 });
    expect(currentOccurrence(schedule([earlier]), NOW)?.lessonId).toBe(
      'earlier',
    );
  });

  it('finds nothing before the first lesson or on another day', () => {
    const later = lesson({ id: 'later', day: 3, slot: 5 });
    const yesterday = lesson({ id: 'yesterday', day: 2, slot: 1 });
    expect(currentOccurrence(schedule([later, yesterday]), NOW)).toBeNull();
  });

  it('skips Dalton lessons and narrows to a subject when asked', () => {
    const dalton = lesson({
      id: 'dalton',
      day: 3,
      slot: 3,
      isDalton: true,
      subjectId: null,
    });
    const english = lesson({
      id: 'english',
      day: 3,
      slot: 2,
      subjectId: 'english',
    });
    const math = lesson({ id: 'math', day: 3, slot: 1 });

    const occurrences = schedule([dalton, english, math]);
    expect(currentOccurrence(occurrences, NOW)?.lessonId).toBe('english');
    expect(
      currentOccurrence(occurrences, NOW, {
        subjectId: 'math',
        courseId: null,
      })?.lessonId,
    ).toBe('math');
  });
});

describe('nextOccurrence', () => {
  const found = (
    lessons: Lesson[],
    changes: Substitution[] = [],
    holidays: Holiday[] = [],
  ) =>
    named(
      nextOccurrence(schedule(lessons, changes, null, holidays), math, NOW, 15),
    );

  it('takes the lesson later today over one on another day', () => {
    const later = lesson({ id: 'later', day: 3, slot: 5 });
    const thursday = lesson({ id: 'thu', day: 4 });

    expect(found([thursday, later])).toBe('later 2026-11-25');
  });

  it('passes over the lesson that is on', () => {
    const on = lesson({ id: 'on', day: 3, slot: 3 });

    expect(found([on])).toBe('on 2026-12-02');
  });

  it('passes over cancelled lessons and finds moved ones where they are', () => {
    const thursday = lesson({ id: 'thu', day: 4 });
    const monday = lesson({ id: 'mon', day: 1 });
    const changes = [
      change({ lessonId: 'thu', cancelled: true }),
      change({ lessonId: 'mon', weekStart: '2026-11-30', day: 2 }),
    ];

    expect(found([thursday, monday], changes)).toBe('mon 2026-12-01');
  });

  it('finds the first lesson after the holidays', () => {
    const friday = lesson({ id: 'fri', day: 5 });
    const holidays = [holiday('2026-11-26', '2027-02-26')];

    expect(found([friday], [], holidays)).toBe('fri 2027-03-05');
  });

  it('finds nothing for a subject without lessons', () => {
    expect(found([lesson({ subjectId: 'english' })])).toBeNull();
  });
});

describe('lessonWeekKeyOfNote', () => {
  const note = { lessonId: 'mon', lessonDate: '2026-11-30' };

  it('still names a lesson that moved within its week', () => {
    expect(lessonWeekKeyOfNote(note)).toBe(lessonWeekKey('mon', '2026-12-02'));
    expect(lessonWeekKeyOfNote(note)).toBe(lessonWeekKey('mon', '2026-12-06'));
  });

  it('tells apart weeks and lessons', () => {
    expect(lessonWeekKeyOfNote(note)).not.toBe(
      lessonWeekKey('mon', '2026-11-29'),
    );
    expect(lessonWeekKeyOfNote(note)).not.toBe(
      lessonWeekKey('tue', '2026-11-30'),
    );
  });

  it('names none for a note without a lesson, or whose lesson is gone', () => {
    expect(lessonWeekKeyOfNote({})).toBeNull();
    expect(lessonWeekKeyOfNote({ lessonDate: '2026-11-30' })).toBeNull();
  });
});

describe('isSameLesson', () => {
  it('compares the lesson and its day', () => {
    const link = { lessonId: 'a', date: '2026-11-25' };
    expect(isSameLesson(link, { ...link })).toBe(true);
    expect(isSameLesson(link, { ...link, date: '2026-11-18' })).toBe(false);
    expect(isSameLesson(link, null)).toBe(false);
  });
});
