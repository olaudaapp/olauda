import { describe, expect, it } from 'vitest';
import type { AbWeeks, Lesson, Substitution } from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import {
  currentOccurrence,
  isSameLesson,
  latestStartedOccurrence,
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
): OccurrenceSchedule => ({
  lessons,
  abWeeks,
  substitutionsOfWeek: (weekStart) =>
    changes.filter((sub) => sub.weekStart === weekStart),
});

// Wednesday, 25 November 2026, 10:00. The default day starts at 8:00 with
// 45 minutes a period and no breaks, so period 3 runs 9:30 to 10:15.
const NOW = new Date(2026, 10, 25, 10, 0);

describe('recentOccurrences', () => {
  it('lists the subject’s lessons up to today, the latest first', () => {
    const monday = lesson({ id: 'mon', day: 1, slot: 2 });
    const wednesday = lesson({ id: 'wed', day: 3, slot: 5 });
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
      currentOccurrence(
        schedule([earlier, on, later]),
        DEFAULT_SCHEDULE_CONFIG,
        NOW,
      )?.lessonId,
    ).toBe('on');
  });

  it('falls back to the last lesson today that has started', () => {
    const earlier = lesson({ id: 'earlier', day: 3, slot: 1 });
    expect(
      currentOccurrence(schedule([earlier]), DEFAULT_SCHEDULE_CONFIG, NOW)
        ?.lessonId,
    ).toBe('earlier');
  });

  it('finds nothing before the first lesson or on another day', () => {
    const later = lesson({ id: 'later', day: 3, slot: 5 });
    const yesterday = lesson({ id: 'yesterday', day: 2, slot: 1 });
    expect(
      currentOccurrence(
        schedule([later, yesterday]),
        DEFAULT_SCHEDULE_CONFIG,
        NOW,
      ),
    ).toBeNull();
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
    expect(
      currentOccurrence(occurrences, DEFAULT_SCHEDULE_CONFIG, NOW)?.lessonId,
    ).toBe('english');
    expect(
      currentOccurrence(occurrences, DEFAULT_SCHEDULE_CONFIG, NOW, {
        subjectId: 'math',
        courseId: null,
      })?.lessonId,
    ).toBe('math');
  });
});

describe('latestStartedOccurrence', () => {
  const math = { subjectId: 'math', courseId: null };
  const found = (
    lessons: Lesson[],
    now = NOW,
    changes: Substitution[] = [],
  ) => {
    const occurrence = latestStartedOccurrence(
      schedule(lessons, changes),
      DEFAULT_SCHEDULE_CONFIG,
      math,
      now,
      4,
    );
    return occurrence && `${occurrence.lessonId} ${occurrence.date}`;
  };

  it('takes today’s lesson once it has started', () => {
    const monday = lesson({ id: 'mon', day: 1 });
    const wednesday = lesson({ id: 'wed', day: 3, slot: 3 });

    expect(found([monday, wednesday])).toBe('wed 2026-11-25');
  });

  it('falls back to an earlier day before today’s lesson starts', () => {
    const monday = lesson({ id: 'mon', day: 1 });
    const later = lesson({ id: 'later', day: 3, slot: 5 });

    expect(found([monday, later])).toBe('mon 2026-11-23');
  });

  it('reaches back to last week and past cancelled lessons', () => {
    const thursday = lesson({ id: 'thu', day: 4 });
    const monday = lesson({ id: 'mon', day: 1 });
    const cancelled = [change({ lessonId: 'mon', cancelled: true })];

    expect(found([thursday, monday], NOW, cancelled)).toBe('thu 2026-11-19');
  });

  it('finds nothing for a subject without lessons', () => {
    expect(found([lesson({ subjectId: 'english' })])).toBeNull();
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
