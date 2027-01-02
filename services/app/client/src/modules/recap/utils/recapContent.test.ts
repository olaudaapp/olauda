import { describe, expect, it } from 'vitest';
import type { NoteSummary } from '@/modules/notes/types';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import type { DayTask } from '@/modules/schedule/utils/dayItems';
import { dayLessonRows } from '@/modules/schedule/utils/dayLessons';
import { groupOverlappingLessons } from '@/modules/schedule/utils/lesson';
import { parseIsoDate } from '@/common/utils/isoDate';
import { weekdayOf } from '@/modules/schedule/utils/weekday';
import type { Task } from '@/modules/tasks/types';
import {
  isRecapEmpty,
  lessonKey,
  recapOf,
  type RecapSource,
} from './recapContent';

const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: {},
  dayBreaks: {},
};

const lesson = (
  id: string,
  day: number,
  slot: number,
  subjectId: string,
  overrides: Partial<Lesson> = {},
) =>
  ({
    id,
    day,
    slot,
    duration: 1,
    subjectId,
    courseId: null,
    isDalton: false,
    room: 'A101',
    ...overrides,
  }) as Lesson;

// December 21, 2026 is a Monday.
const MONDAY = '2026-12-21';
const TUESDAY = '2026-12-22';
const FRIDAY = '2026-12-25';
const timetable = [
  lesson('mon-math-1', 1, 1, 'math'),
  lesson('mon-math-2', 1, 2, 'math'),
  lesson('mon-art', 1, 3, 'art'),
  lesson('tue-english', 2, 1, 'english'),
  lesson('fri-math', 5, 1, 'math'),
];

const task = (id: string, overrides: Partial<Task> = {}): DayTask => ({
  task: {
    id,
    category: 'assignment',
    subjectId: 'math',
    courseId: null,
    createdAt: `${MONDAY}T15:00:00Z`,
    dueDate: `${FRIDAY}T07:00:00Z`,
    ...overrides,
  } as Task,
  archived: false,
});

const note = (id: string, overrides: Partial<NoteSummary> = {}) =>
  ({
    id,
    subjectId: 'math',
    courseId: null,
    lessonId: 'mon-math-1',
    lessonDate: MONDAY,
    createdAt: `${MONDAY}T15:00:00Z`,
    ...overrides,
  }) as NoteSummary;

const source = (overrides: Partial<RecapSource> = {}): RecapSource => {
  const lessonsOn = (date: string) => {
    const day = weekdayOf(parseIsoDate(date));
    return timetable.filter((lesson) => lesson.day === day);
  };
  return {
    lessonsOn,
    rowsOn: (date) =>
      dayLessonRows(
        groupOverlappingLessons([...lessonsOn(date)]),
        weekdayOf(parseIsoDate(date)),
        new Set(),
      ),
    hasSchoolOn: (date) => weekdayOf(parseIsoDate(date)) <= 5,
    tasks: [],
    notes: [],
    gaveHomework: new Map(),
    timesOn: () => config,
    courses: [],
    timeZone: 'Europe/Berlin',
    ...overrides,
  };
};

/** The ids in each lesson of the days, by its first slot, and those in none. */
const placesOf = (days: string[], overrides: Partial<RecapSource>) =>
  recapOf(days, source(overrides)).map(({ date, lessons, others }) => {
    const idsOf = ({ notes, tasks }: typeof others) => [
      ...notes.map(({ id }) => id),
      ...tasks.map(({ task }) => task.id),
    ];
    return [
      date,
      Object.fromEntries(
        lessons
          .map((lesson) => [lesson.firstSlot, idsOf(lesson)] as const)
          .filter(([, ids]) => ids.length > 0),
      ),
      idsOf(others),
    ];
  });

describe('recapOf', () => {
  it('puts notes and tasks into the lesson they are from', () => {
    expect(
      placesOf([MONDAY], {
        tasks: [task('homework')],
        // The second period of the double lesson counts as the same.
        notes: [note('first'), note('second', { lessonId: 'mon-math-2' })],
      }),
    ).toEqual([[MONDAY, { 1: ['first', 'second', 'homework'] }, []]]);
  });

  it('finds homework added days after the lesson was missed', () => {
    const tasks = [task('late', { createdAt: '2026-12-24T18:00:00Z' })];
    expect(placesOf([MONDAY], { tasks })).toEqual([
      [MONDAY, { 1: ['late'] }, []],
    ]);
  });

  it('leaves out what a lesson gave that was not missed', () => {
    const tasks = [
      task('known', {
        createdAt: '2026-12-25T15:00:00Z',
        dueDate: '2026-12-28T07:00:00Z',
      }),
    ];
    expect(placesOf([MONDAY], { tasks })).toEqual([[MONDAY, {}, []]]);
  });

  it('leaves out what the member noted for themself', () => {
    const tasks = [task('own', { private: true }), task('homework')];
    expect(placesOf([MONDAY], { tasks })).toEqual([
      [MONDAY, { 1: ['homework'] }, []],
    ]);
  });

  it('has what was due in a missed lesson', () => {
    const tasks = [
      task('exam', {
        category: 'exam',
        createdAt: '2026-12-10T15:00:00Z',
        dueDate: `${MONDAY}T07:00:00Z`,
      }),
    ];
    expect(placesOf([MONDAY], { tasks })).toEqual([
      [MONDAY, { 1: ['exam'] }, []],
    ]);
  });

  it('shows a task given and due on missed days once, where it was given', () => {
    expect(placesOf([MONDAY, FRIDAY], { tasks: [task('both')] })).toEqual([
      [MONDAY, { 1: ['both'] }, []],
      [FRIDAY, {}, []],
    ]);
  });

  it('has what came in on the day without a lesson to go with', () => {
    const tasks = [
      task('trip', { subjectId: null }),
      task('of Friday', { createdAt: `${TUESDAY}T15:00:00Z` }),
    ];
    expect(placesOf([TUESDAY], { tasks })).toEqual([
      [TUESDAY, {}, ['of Friday']],
    ]);
    expect(placesOf([MONDAY], { tasks: [tasks[0]!] })).toEqual([
      [MONDAY, {}, ['trip']],
    ]);
  });

  it('counts the weekend to the missed Friday before it', () => {
    const dueDate = '2026-12-30T07:00:00Z';
    const tasks = [
      task('saturday', {
        subjectId: null,
        createdAt: '2026-12-26T15:00:00Z',
        dueDate,
      }),
      task('monday', {
        subjectId: null,
        createdAt: '2026-12-28T15:00:00Z',
        dueDate,
      }),
    ];
    expect(placesOf([FRIDAY], { tasks })).toEqual([[FRIDAY, {}, ['saturday']]]);
  });

  it('finds the lesson of a note that names none by its subject', () => {
    expect(
      placesOf([MONDAY], {
        notes: [
          note('art', { subjectId: 'art', lessonId: null, lessonDate: null }),
          note('other', { subjectId: 'english', lessonId: null }),
        ],
      }),
    ).toEqual([[MONDAY, { 3: ['art'] }, ['other']]]);
  });

  it('sorts tasks by when they are due', () => {
    const tasks = [
      task('later', { dueDate: '2026-12-30T07:00:00Z' }),
      task('sooner'),
    ];
    expect(placesOf([MONDAY], { tasks })).toEqual([
      [MONDAY, { 1: ['sooner', 'later'] }, []],
    ]);
  });

  describe('homework', () => {
    const homeworkOf = (overrides: Partial<RecapSource>) =>
      recapOf([MONDAY], source(overrides))[0]!.lessons.map(
        ({ homework }) => homework,
      );

    it('says only what is known', () => {
      expect(homeworkOf({})).toEqual([null, null]);
      expect(
        homeworkOf({
          gaveHomework: new Map([
            [lessonKey('mon-math-2', MONDAY), false],
            [lessonKey('mon-art', MONDAY), true],
          ]),
        }),
      ).toEqual(['none', 'missing']);
    });

    it('goes by the end of a double period', () => {
      expect(
        homeworkOf({
          gaveHomework: new Map([
            [lessonKey('mon-math-1', MONDAY), false],
            [lessonKey('mon-math-2', MONDAY), true],
          ]),
        }),
      ).toEqual(['missing', null]);
    });

    it('is told by the task once somebody added it', () => {
      expect(
        homeworkOf({
          tasks: [task('homework')],
          gaveHomework: new Map([[lessonKey('mon-math-2', MONDAY), true]]),
        }),
      ).toEqual([null, null]);
    });
  });
});

describe('isRecapEmpty', () => {
  const emptyWith = (overrides: Partial<RecapSource>) =>
    isRecapEmpty(recapOf([MONDAY], source(overrides))[0]!);

  it('is true while nobody added or answered anything', () => {
    expect(emptyWith({})).toBe(true);
    expect(emptyWith({ notes: [note('a')] })).toBe(false);
    expect(emptyWith({ tasks: [task('a', { subjectId: null })] })).toBe(false);
    expect(
      emptyWith({
        gaveHomework: new Map([[lessonKey('mon-art', MONDAY), false]]),
      }),
    ).toBe(false);
  });
});
