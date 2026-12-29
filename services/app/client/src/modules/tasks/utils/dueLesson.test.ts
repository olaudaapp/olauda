import { describe, expect, it } from 'vitest';
import type { Holiday, Lesson, Substitution } from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import {
  dueSlotOn,
  dueWeekRange,
  inDueOrder,
  isDueInLesson,
  nextLessonDay,
  type DueLessonSchedule,
  type LessonCalendar,
} from './dueLesson';

const TUESDAY = '2026-10-13T00:00:00.000Z';
const WEDNESDAY = '2026-10-14T00:00:00.000Z';
const NEXT_TUESDAY = '2026-10-20T00:00:00.000Z';
const WEEK = '2026-10-12';
const CREATED_AT = '2026-01-01T00:00:00Z';
const TIME_ZONE = 'Europe/Berlin';
const NEXT_WEEK = '2026-10-19';

interface TestTask {
  id: string;
  dueDate: string;
  subjectId: string | null;
  courseId: string | null;
  takesCourse: boolean;
  category?: 'assignment' | 'exam';
  dueTime?:
    | { kind: 'lesson' }
    | { kind: 'period'; slot: number }
    | { kind: 'time'; minutes: number }
    | null;
}

const task = (
  id: string,
  subjectId: string | null,
  {
    dueDate = TUESDAY,
    courseId = null,
    takesCourse = true,
    category,
    dueTime,
  }: Partial<
    Pick<
      TestTask,
      'dueDate' | 'courseId' | 'takesCourse' | 'category' | 'dueTime'
    >
  > = {},
): TestTask => ({
  id,
  dueDate,
  subjectId,
  courseId,
  takesCourse,
  category,
  dueTime,
});

const lesson = (
  id: string,
  subjectId: string,
  day: number,
  slot: number,
  courseId: string | null = null,
): Lesson => ({
  id,
  subjectId,
  courseId,
  day,
  slot,
  duration: 1,
  isDalton: false,
});

const cancel = (lessonId: string, weekStart = WEEK): Substitution => ({
  id: `cancel-${lessonId}`,
  lessonId,
  weekStart,
  cancelled: true,
  createdAt: CREATED_AT,
});

function schedule(
  lessons: Lesson[],
  {
    substitutions = [],
    courses = [],
  }: {
    substitutions?: Substitution[];
    courses?: DueLessonSchedule['courses'];
  } = {},
): DueLessonSchedule {
  return {
    ...scheduleOfGroup(null),
    lessons,
    substitutionsOfWeek: (weekStart) =>
      substitutions.filter((sub) => sub.weekStart === weekStart),
    courses,
    timeZone: TIME_ZONE,
  };
}

const ids = (tasks: TestTask[]) => tasks.map(({ id }) => id);

function order(
  tasks: TestTask[],
  dueSchedule: DueLessonSchedule,
  ownCoursesFirst = false,
) {
  return ids(inDueOrder(tasks, dueSchedule, { ownCoursesFirst }));
}

describe('inDueOrder', () => {
  it('orders the tasks of a day by their subject’s first lesson', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 5),
      lesson('math-2', 'math', 2, 1),
      lesson('art-1', 'art', 2, 3),
    ];

    expect(
      order([task('art', 'art'), task('math', 'math')], schedule(lessons)),
    ).toEqual(['math', 'art']);
  });

  it('keeps the days in the order they came in', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 6),
      lesson('art-1', 'art', 3, 1),
    ];
    const tasks = [
      task('math', 'math'),
      task('art', 'art', { dueDate: WEDNESDAY }),
    ];

    expect(order(tasks, schedule(lessons))).toEqual(['math', 'art']);
    expect(order(tasks.toReversed(), schedule(lessons))).toEqual([
      'art',
      'math',
    ]);
  });

  it('skips a cancelled lesson while the subject has another that day', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 1),
      lesson('math-2', 'math', 2, 5),
      lesson('art-1', 'art', 2, 3),
    ];

    expect(
      order(
        [task('math', 'math'), task('art', 'art')],
        schedule(lessons, { substitutions: [cancel('math-1')] }),
      ),
    ).toEqual(['art', 'math']);
  });

  it('puts tasks without a lesson that day after those with one', () => {
    const lessons = [
      lesson('art-1', 'art', 2, 8),
      lesson('math-1', 'math', 3, 1),
    ];

    expect(
      order(
        [task('math', 'math'), task('custom', null), task('art', 'art')],
        schedule(lessons),
      ),
    ).toEqual(['art', 'math', 'custom']);
  });

  it('puts tasks whose lessons are all cancelled last on their day', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 1),
      lesson('math-2', 'math', 2, 2),
      lesson('art-1', 'art', 2, 8),
      lesson('bio-1', 'bio', 3, 1),
    ];
    const tasks = [
      task('math', 'math'),
      task('bio', 'bio'),
      task('art', 'art'),
      task('next-day', 'bio', { dueDate: WEDNESDAY }),
    ];

    expect(
      order(
        tasks,
        schedule(lessons, {
          substitutions: [cancel('math-1'), cancel('math-2')],
        }),
      ),
    ).toEqual(['art', 'bio', 'math', 'next-day']);
  });

  it('applies only the changes of the week the task is due in', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 1),
      lesson('art-1', 'art', 2, 3),
    ];
    const tasks = [
      task('art', 'art', { dueDate: NEXT_TUESDAY }),
      task('math', 'math', { dueDate: NEXT_TUESDAY }),
    ];

    expect(
      order(tasks, schedule(lessons, { substitutions: [cancel('math-1')] })),
    ).toEqual(['math', 'art']);
    expect(
      order(
        tasks,
        schedule(lessons, { substitutions: [cancel('math-1', NEXT_WEEK)] }),
      ),
    ).toEqual(['art', 'math']);
  });

  it('follows a lesson moved to another day', () => {
    const lessons = [
      lesson('math-1', 'math', 3, 1),
      lesson('art-1', 'art', 2, 3),
    ];
    const moved: Substitution = {
      id: 'move',
      lessonId: 'math-1',
      weekStart: WEEK,
      day: 2,
      cancelled: false,
      createdAt: CREATED_AT,
    };

    expect(
      order(
        [task('art', 'art'), task('math', 'math')],
        schedule(lessons, { substitutions: [moved] }),
      ),
    ).toEqual(['math', 'art']);
  });

  it('treats a lesson given over to another subject as cancelled', () => {
    const lessons = [
      lesson('math-1', 'math', 2, 1),
      lesson('art-1', 'art', 2, 3),
    ];
    const replaced: Substitution = {
      id: 'replace',
      lessonId: 'math-1',
      weekStart: WEEK,
      subject: 'Physics',
      cancelled: false,
      createdAt: CREATED_AT,
    };

    expect(
      order(
        [task('math', 'math'), task('art', 'art')],
        schedule(lessons, { substitutions: [replaced] }),
      ),
    ).toEqual(['art', 'math']);
  });

  it('matches a course task to its course and the whole subject’s lessons', () => {
    const lessons = [
      lesson('math-a', 'math', 2, 1, 'math-a'),
      lesson('math-b', 'math', 2, 6, 'math-b'),
      lesson('art-1', 'art', 2, 3),
      lesson('bio-all', 'bio', 2, 2),
    ];
    const tasks = [
      task('math-b', 'math', { courseId: 'math-b' }),
      task('art', 'art'),
      task('bio-a', 'bio', { courseId: 'bio-a' }),
    ];

    expect(order(tasks, schedule(lessons))).toEqual(['bio-a', 'art', 'math-b']);
  });

  it('matches a subject task to the member’s own course of it', () => {
    const lessons = [
      lesson('math-a', 'math', 2, 1, 'math-a'),
      lesson('math-b', 'math', 2, 6, 'math-b'),
      lesson('art-1', 'art', 2, 3),
    ];
    const tasks = [task('math', 'math'), task('art', 'art')];

    expect(order(tasks, schedule(lessons))).toEqual(['math', 'art']);
    expect(
      order(
        tasks,
        schedule(lessons, {
          courses: [{ subjectId: 'math', courseId: 'math-b' }],
        }),
      ),
    ).toEqual(['art', 'math']);
  });

  describe('with the member’s own courses first', () => {
    const lessons = [
      lesson('math-a', 'math', 2, 1, 'math-a'),
      lesson('math-b', 'math', 2, 1, 'math-b'),
      lesson('art-1', 'art', 2, 3),
    ];

    it('breaks a tie in favour of the member’s course', () => {
      const tasks = [
        task('other', 'math', { courseId: 'math-a', takesCourse: false }),
        task('own', 'math', { courseId: 'math-b', takesCourse: true }),
      ];

      expect(order(tasks, schedule(lessons), true)).toEqual(['own', 'other']);
      expect(order(tasks, schedule(lessons), false)).toEqual(['other', 'own']);
    });

    it('breaks ties among tasks without a lesson or with cancelled ones', () => {
      const tasks = [
        task('other-none', 'bio', { takesCourse: false }),
        task('own-none', 'chem', { takesCourse: true }),
      ];

      expect(order(tasks, schedule(lessons), true)).toEqual([
        'own-none',
        'other-none',
      ]);
    });

    it('never moves the member’s course ahead of an earlier lesson', () => {
      const tasks = [
        task('other', 'math', { courseId: 'math-a', takesCourse: false }),
        task('own', 'art', { takesCourse: true }),
      ];

      expect(order(tasks, schedule(lessons), true)).toEqual(['other', 'own']);
    });
  });
});

describe('dueWeekRange', () => {
  it('spans the weeks of the earliest and latest task', () => {
    expect(
      dueWeekRange(
        [
          { dueDate: NEXT_TUESDAY },
          { dueDate: TUESDAY },
          { dueDate: WEDNESDAY },
        ],
        TIME_ZONE,
      ),
    ).toEqual({ from: WEEK, to: NEXT_WEEK });
  });

  it('is empty without tasks', () => {
    expect(dueWeekRange([], TIME_ZONE)).toBeNull();
  });
});

describe('isDueInLesson', () => {
  const TUESDAY_DATE = '2026-10-13';

  function dueIn(
    dueTask: TestTask,
    dueLesson: Lesson,
    dayLessons: Lesson[],
    courses: DueLessonSchedule['courses'] = [],
  ) {
    return isDueInLesson(
      dueTask,
      { lesson: dueLesson, date: TUESDAY_DATE, dayLessons },
      courses,
      TIME_ZONE,
    );
  }

  it('matches the first lesson of the task’s subject that day', () => {
    const first = lesson('math-1', 'math', 2, 1);
    const second = lesson('math-2', 'math', 2, 5);
    const dayLessons = [second, first];

    expect(dueIn(task('t', 'math'), first, dayLessons)).toBe(true);
    expect(dueIn(task('t', 'math'), second, dayLessons)).toBe(false);
  });

  it('skips a task due another day or in another subject', () => {
    const math = lesson('math-1', 'math', 2, 1);

    expect(dueIn(task('t', 'math', { dueDate: WEDNESDAY }), math, [math])).toBe(
      false,
    );
    expect(dueIn(task('t', 'art'), math, [math])).toBe(false);
    expect(dueIn(task('t', null), math, [math])).toBe(false);
  });

  it('moves on to the next lesson once the first is cancelled', () => {
    const first = { ...lesson('math-1', 'math', 2, 1), cancelled: true };
    const second = lesson('math-2', 'math', 2, 5);

    expect(dueIn(task('t', 'math'), first, [first, second])).toBe(false);
    expect(dueIn(task('t', 'math'), second, [first, second])).toBe(true);
  });

  it('keeps a task in each lesson when all of them are cancelled', () => {
    const first = { ...lesson('math-1', 'math', 2, 1), cancelled: true };
    const second = { ...lesson('math-2', 'math', 2, 5), cancelled: true };

    expect(dueIn(task('t', 'math'), first, [first, second])).toBe(true);
    expect(dueIn(task('t', 'math'), second, [first, second])).toBe(true);
  });

  it('matches a course’s task only in that course’s lesson', () => {
    const courseA = lesson('math-a', 'math', 2, 1, 'a');
    const courseB = lesson('math-b', 'math', 2, 3, 'b');
    const dayLessons = [courseA, courseB];
    const courseTask = task('t', 'math', { courseId: 'b' });

    expect(dueIn(courseTask, courseA, dayLessons)).toBe(false);
    expect(dueIn(courseTask, courseB, dayLessons)).toBe(true);
  });

  it('matches a subject’s task in the member’s own course', () => {
    const courseA = lesson('math-a', 'math', 2, 1, 'a');
    const courseB = lesson('math-b', 'math', 2, 3, 'b');
    const dayLessons = [courseA, courseB];
    const courses = [{ subjectId: 'math', courseId: 'b' }];

    expect(dueIn(task('t', 'math'), courseA, dayLessons, courses)).toBe(false);
    expect(dueIn(task('t', 'math'), courseB, dayLessons, courses)).toBe(true);
  });

  it('never matches a Dalton lesson', () => {
    const dalton = { ...lesson('dalton', 'math', 2, 1), isDalton: true };

    expect(dueIn(task('t', 'math'), dalton, [dalton])).toBe(false);
  });

  it('keeps an assignment deadline after the member’s end of day off its lesson page', () => {
    // Slot 1 ends at 08:45, slot 2 at 09:30; slot 3 is cancelled so day ends at 09:30.
    const math = lesson('math-1', 'math', 2, 1);
    const art = lesson('art-2', 'art', 2, 2);
    const cancelled = { ...lesson('bio-3', 'bio', 2, 3), cancelled: true };
    const dayLessons = [math, art, cancelled];

    const afterDayEnd = task('after', 'math', {
      category: 'assignment',
      dueTime: { kind: 'time', minutes: 9 * 60 + 31 },
    });
    const atDayEnd = task('at-end', 'math', {
      category: 'assignment',
      dueTime: { kind: 'time', minutes: 9 * 60 + 30 },
    });
    const lateExam = task('exam', 'math', {
      category: 'exam',
      dueTime: { kind: 'time', minutes: 18 * 60 },
    });

    expect(
      isDueInLesson(
        afterDayEnd,
        {
          lesson: math,
          date: TUESDAY_DATE,
          dayLessons,
          config: DEFAULT_SCHEDULE_CONFIG,
        },
        [],
        TIME_ZONE,
      ),
    ).toBe(false);
    expect(
      isDueInLesson(
        atDayEnd,
        {
          lesson: math,
          date: TUESDAY_DATE,
          dayLessons,
          config: DEFAULT_SCHEDULE_CONFIG,
        },
        [],
        TIME_ZONE,
      ),
    ).toBe(true);
    expect(
      isDueInLesson(
        lateExam,
        {
          lesson: math,
          date: TUESDAY_DATE,
          dayLessons,
          config: DEFAULT_SCHEDULE_CONFIG,
        },
        [],
        TIME_ZONE,
      ),
    ).toBe(true);
  });

  it('matches a task given an explicit period only to that period’s lesson', () => {
    const first = lesson('math-1', 'math', 2, 1);
    const second = lesson('math-5', 'math', 2, 5);
    const dayLessons = [first, second];
    const inPeriod5 = task('t', 'math', {
      category: 'assignment',
      dueTime: { kind: 'period', slot: 5 },
    });

    expect(dueIn(inPeriod5, first, dayLessons)).toBe(false);
    expect(dueIn(inPeriod5, second, dayLessons)).toBe(true);
  });
});

describe('the lesson calendar of a new task', () => {
  // Periods start at 08:00, 08:45 and 09:30.
  const TUESDAY_0900 = new Date(2026, 9, 13, 9, 0);
  const math = { subjectId: 'math', courseId: null };

  function calendar(
    lessons: Lesson[],
    {
      substitutions = [],
      holidays = [],
    }: { substitutions?: Substitution[]; holidays?: Holiday[] } = {},
  ): LessonCalendar {
    return {
      ...scheduleOfGroup(null),
      lessons,
      substitutionsOfWeek: (weekStart) =>
        substitutions.filter((sub) => sub.weekStart === weekStart),
      holidays,
      courses: [],
    };
  }

  const holiday = (startDate: string, endDate = startDate): Holiday => ({
    kind: 'school',
    startDate,
    endDate,
    name: {
      de: 'Ferien',
      en: 'Holidays',
      es: 'Vacaciones',
      fr: 'Vacances',
      tr: 'Tatil',
    },
    addedByGroup: false,
  });

  it('finds the period of the subject’s first lesson that day to take place', () => {
    const lessons = [
      lesson('early', 'math', 2, 1),
      lesson('late', 'math', 2, 4),
    ];

    expect(dueSlotOn(math, '2026-10-13', calendar(lessons))).toBe(1);
    expect(
      dueSlotOn(
        math,
        '2026-10-13',
        calendar(lessons, { substitutions: [cancel('early')] }),
      ),
    ).toBe(4);
  });

  it('finds no period on a day without the subject’s lessons', () => {
    const lessons = [lesson('math', 'math', 2, 1), lesson('art', 'art', 3, 1)];

    expect(dueSlotOn(math, '2026-10-14', calendar(lessons))).toBeNull();
    expect(
      dueSlotOn(
        math,
        '2026-10-13',
        calendar(lessons, { holidays: [holiday('2026-10-12', '2026-10-16')] }),
      ),
    ).toBeNull();
  });

  it('follows a lesson moved to another day', () => {
    const moved: Substitution = {
      id: 'move',
      lessonId: 'math',
      weekStart: WEEK,
      day: 4,
      cancelled: false,
      createdAt: CREATED_AT,
    };
    const lessons = [lesson('math', 'math', 2, 1)];

    expect(
      dueSlotOn(
        math,
        '2026-10-15',
        calendar(lessons, { substitutions: [moved] }),
      ),
    ).toBe(1);
  });

  it('picks today while the lesson has yet to start', () => {
    const lessons = [lesson('math', 'math', 2, 3)];

    expect(nextLessonDay(math, calendar(lessons), TUESDAY_0900, 14)).toBe(
      '2026-10-13',
    );
  });

  it('picks the next lesson once today’s has started', () => {
    const lessons = [lesson('tue', 'math', 2, 1), lesson('thu', 'math', 4, 1)];

    expect(nextLessonDay(math, calendar(lessons), TUESDAY_0900, 14)).toBe(
      '2026-10-15',
    );
  });

  it('skips cancelled lessons and holidays', () => {
    const lessons = [lesson('wed', 'math', 3, 1), lesson('thu', 'math', 4, 1)];
    const days = calendar(lessons, {
      substitutions: [cancel('wed')],
      holidays: [holiday('2026-10-15', '2026-10-19')],
    });

    expect(nextLessonDay(math, days, TUESDAY_0900, 14)).toBe('2026-10-21');
  });

  it('waits for the week that has the lesson', () => {
    const lab = calendar([{ ...lesson('lab', 'math', 2, 1), abWeek: 'A' }]);
    const days: LessonCalendar = {
      ...lab,
      timetables: lab.timetables.map((timetable) => ({
        ...timetable,
        hasAbWeeks: true,
      })),
      abWeeks: [{ from: WEEK, week: 'A' }],
    };

    // Today's has started, and next week is a B week.
    expect(nextLessonDay(math, days, TUESDAY_0900, 14)).toBe('2026-10-27');
  });

  it('looks no further ahead than it is told', () => {
    const lessons = [lesson('mon', 'math', 1, 1)];

    expect(nextLessonDay(math, calendar(lessons), TUESDAY_0900, 5)).toBeNull();
    expect(nextLessonDay(math, calendar(lessons), TUESDAY_0900, 6)).toBe(
      '2026-10-19',
    );
  });
});
