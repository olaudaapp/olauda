import { describe, expect, it } from 'vitest';
import type {
  Holiday,
  Lesson,
  Schedule,
  Substitution,
} from '@/modules/schedule/types';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import { DEFAULT_SCHOOL_DAYS } from '@/modules/schedule/utils/weekday';
import {
  holidayTimeline,
  scheduleTimeline,
  taskTimeline,
  type WidgetContext,
} from './widgetTimelines';

const context: WidgetContext = {
  groupId: 'class',
  timeZone: 'Europe/Berlin',
  today: '2026-03-27',
  schoolDays: DEFAULT_SCHOOL_DAYS,
  locale: 'en',
  t: (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key),
  te: () => false,
  path: (route) => JSON.stringify(route),
};

const holiday: Holiday = {
  kind: 'school',
  startDate: '2026-03-30',
  endDate: '2026-04-03',
  name: { de: 'Osterferien', en: 'Spring Break', es: '', fr: '', tr: '' },
  addedByGroup: false,
};

describe('holiday countdown', () => {
  it('links a missing location to the group’s region settings', () => {
    const [frame] = holidayTimeline(context, [], false).entries;
    expect(frame?.path).toContain('"subTab":"region"');
    expect(frame?.heading).toBe('groups.settings.region.missing');
    expect(frame?.days).toBeUndefined();
  });

  it('counts down to holidays the group added without a region, not to a single day off', () => {
    const dayOff = {
      ...holiday,
      startDate: '2026-03-28',
      endDate: '2026-03-28',
      addedByGroup: true,
    };
    const added = { ...holiday, addedByGroup: true };
    expect(
      holidayTimeline(context, [dayOff, added], false).entries[0],
    ).toMatchObject({ days: 3, heading: 'Spring Break' });
    expect(
      holidayTimeline(context, [dayOff], false).entries[0]?.path,
    ).toContain('"subTab":"region"');
  });

  it('is back on the first weekday the group has school', () => {
    const { entries } = holidayTimeline(
      { ...context, today: holiday.endDate, schoolDays: [2, 3, 6] },
      [holiday],
    );
    expect(entries[0]).toMatchObject({
      days: 1,
      heading: 'schedule.back_to_school',
    });
    expect(entries[0]?.path).toContain('2026-04-04');
  });

  it('counts calendar days over the clock change and skips a public holiday after the break', () => {
    const monday = {
      ...holiday,
      kind: 'public' as const,
      startDate: '2026-04-06',
      endDate: '2026-04-06',
    };
    const { entries } = holidayTimeline({ ...context, locale: 'de' }, [
      monday,
      holiday,
      holiday,
    ]);
    expect(entries[0]).toMatchObject({ days: 3, heading: 'Osterferien' });
    expect(entries[2]?.days).toBe(1);
    expect(entries[3]).toMatchObject({
      days: 8,
      heading: 'schedule.back_to_school',
    });
    expect(entries[3]?.path).toContain('2026-04-07');
    expect(entries.at(-2)?.days).toBe(1);
    expect(entries.at(-1)).not.toHaveProperty('days');
  });

  it('ignores public holidays and rolls through a break across years', () => {
    const { entries } = holidayTimeline({ ...context, today: '2026-12-30' }, [
      { ...holiday, startDate: '2027-02-01', endDate: '2027-02-05' },
      {
        ...holiday,
        kind: 'public',
        startDate: '2027-01-01',
        endDate: '2027-01-01',
      },
      { ...holiday, startDate: '2026-12-23', endDate: '2027-01-01' },
    ]);
    expect(entries[0]?.days).toBe(5);
    expect(entries[5]).toMatchObject({ heading: 'Spring Break', days: 28 });
    expect(holidayTimeline(context, []).entries[0]?.days).toBeUndefined();
  });
});

const lesson: Lesson = {
  id: 'math',
  day: 5,
  slot: 1,
  duration: 1,
  subjectName: 'Mathematics',
  isDalton: false,
};
/** The same lessons and times on every day there is. */
const everyWeek = (
  lessons: Lesson[],
  changes: Partial<Schedule['timetables'][number]> = {},
): Schedule => ({
  ...scheduleOfGroup(null),
  timetables: scheduleOfGroup(null).timetables.map((timetable) => ({
    ...timetable,
    ...changes,
  })),
  lessons,
});
const change: Substitution = {
  id: 'sub',
  lessonId: 'math',
  weekStart: '2026-03-23',
  createdAt: '2026-03-23T12:00:00Z',
  room: 'B12',
  subject: 'Biology',
  duration: 2,
  cancelled: false,
};

describe('schedule timeline', () => {
  it('updates at the exact lesson boundaries with personal changes and weekday breaks', () => {
    const { entries, timeZone } = scheduleTimeline(
      context,
      everyWeek(
        [
          lesson,
          { ...lesson, id: 'other', outsideCourseSelection: true },
          { ...lesson, id: 'music', slot: 3 },
          { ...lesson, id: 'english', slot: 4 },
        ],
        {
          config: {
            ...DEFAULT_SCHEDULE_CONFIG,
            startTime: '08:00',
            dayBreaks: { 5: { 1: 5, 2: 15 } },
          },
        },
      ),
      [
        {
          monday: '2026-03-23',
          changes: [change, { ...change, lessonId: 'music', cancelled: true }],
        },
        { monday: '2026-03-30', changes: [] },
      ],
      [holiday],
    );
    expect(timeZone).toBe(context.timeZone);
    expect(entries[0]?.rows).toHaveLength(2);
    expect(entries[0]?.rows?.[0]?.active).toBe(false);
    expect(entries[1]?.at).toBe('2026-03-27T08:00');
    expect(entries[1]?.rows?.[0]).toMatchObject({
      title: 'Biology',
      detail: 'B12',
      active: true,
    });
    expect(entries[1]?.rows?.[0]?.path).toContain('2026-03-27');
    expect(entries[2]?.at).toBe('2026-03-27T09:35');
    expect(entries[2]?.rows?.[0]?.path).toContain('english');
    expect(entries[2]?.rows?.[0]?.active).toBe(false);
    expect(entries[3]?.at).toBe('2026-03-27T10:35');
    expect(entries[4]?.rows).toBeUndefined();
    expect(entries.at(-1)?.expired).toBe(true);
  });

  it('follows the group’s school days, a Saturday included', () => {
    const { entries } = scheduleTimeline(
      { ...context, schoolDays: [1, 6] },
      everyWeek([lesson, { ...lesson, id: 'art', day: 6 }]),
      [{ monday: '2026-03-23', changes: [] }],
      [],
    );
    expect(entries[0]?.path).toContain('2026-03-28');
    expect(entries[0]?.rows).toHaveLength(1);
    expect(entries[0]?.rows?.[0]?.path).toContain('art');
  });

  it('shows a lesson of only B weeks in the week that has it', () => {
    const { entries } = scheduleTimeline(
      context,
      {
        ...everyWeek([{ ...lesson, abWeek: 'B' }], { hasAbWeeks: true }),
        abWeeks: [{ from: '2026-03-23', week: 'A' }],
      },
      [
        { monday: '2026-03-23', changes: [] },
        { monday: '2026-03-30', changes: [] },
      ],
      [],
    );
    expect(entries[0]?.path).toContain('2026-04-03');
  });

  it('hands off to the next school day over a weekend, even with no lessons today', () => {
    const { entries } = scheduleTimeline(
      context,
      everyWeek([{ ...lesson, day: 1 }]),
      [
        { monday: '2026-03-23', changes: [] },
        { monday: '2026-03-30', changes: [] },
      ],
      [],
    );
    expect(entries[0]?.path).toContain('2026-03-30');
    expect(entries[2]?.heading).toBe('tasks.sections.tomorrow');
    expect(entries[3]?.heading).toBe('tasks.sections.today');
  });
});

describe('schedule around holidays', () => {
  const weeks = [
    { monday: '2026-03-23', changes: [] },
    { monday: '2026-03-30', changes: [] },
  ];
  const timeline = (
    today: string,
    lessons: Lesson[],
    exams?: Parameters<typeof scheduleTimeline>[4],
    holidays = [holiday],
  ) =>
    scheduleTimeline(
      { ...context, today },
      everyWeek(lessons),
      weeks,
      holidays,
      exams,
    ).entries;
  const at = (entries: ReturnType<typeof timeline>, time: string) =>
    entries.findLast((entry) => entry.at <= time);

  it('names them from the last lesson on instead of showing no lessons', () => {
    const entries = timeline('2026-03-27', [lesson]);
    expect(at(entries, '2026-03-27T08:00')).toMatchObject({
      rows: [{ active: true }],
      note: { text: 'schedule.holidays_start_in {"count":3}' },
    });
    expect(at(entries, '2026-03-27T08:00')?.holidays).toBeUndefined();
    expect(at(entries, '2026-03-27T12:00')).toMatchObject({
      holidays: {
        title: 'Spring Break',
        detail: 'schedule.school_starts_in {"count":10}',
        days: 10,
        back: 'schedule.back_to_school',
        date: 'Mon, Apr 6',
      },
    });
    expect(at(entries, '2026-04-02T12:00')?.holidays?.detail).toContain(
      '"count":4',
    );
  });

  it('counts down past the weeks it knows, until school starts', () => {
    const entries = timeline(
      '2026-03-27',
      [lesson],
      [],
      [{ ...holiday, endDate: '2026-05-01' }],
    );
    expect(at(entries, '2026-05-03T12:00')?.holidays?.detail).toContain(
      '"count":1}',
    );
    expect(entries.at(-1)).toMatchObject({
      at: '2026-05-04T00:00',
      expired: true,
    });
  });

  it('shows the lessons again on the evening before school', () => {
    const entries = timeline(
      '2026-03-27',
      [{ ...lesson, day: 3 }],
      [],
      [{ ...holiday, endDate: '2026-03-31' }],
    );
    const before = at(entries, '2026-03-30T12:00');
    expect(before?.holidays?.title).toBe('Spring Break');
    expect(before?.rows).toBeUndefined();
    const evening = at(entries, '2026-03-31T18:00');
    expect(evening?.holidays).toBeUndefined();
    expect(evening?.heading).toBe('tasks.sections.tomorrow');
    expect(evening?.rows?.[0]?.start).toBe('8:00 AM');
  });

  it('puts a close exam ahead of the holidays, and drops it once it is over', () => {
    const exam = {
      id: 'exam',
      subjectName: 'Biology',
      dueDate: '2026-03-27T07:00:00Z',
    };
    const entries = timeline(
      '2026-03-26',
      [lesson],
      [exam, { ...exam, id: 'far', dueDate: '2026-04-20T07:00:00Z' }],
    );
    expect(at(entries, '2026-03-26T12:00')?.note).toMatchObject({
      text: 'tasks.exam_starts_in {"count":1,"subject":"Biology"}',
      path: expect.stringContaining('"taskId":"exam"'),
    });
    expect(at(entries, '2026-03-27T08:00')?.note?.text).toContain('"count":0');
    expect(at(entries, '2026-03-27T12:00')?.note).toBeUndefined();
  });

  it('names a single day off and stays quiet about holidays far away', () => {
    const dayOff = {
      ...holiday,
      kind: 'public' as const,
      startDate: '2026-03-27',
      endDate: '2026-03-27',
    };
    const far = { ...holiday, startDate: '2026-07-01', endDate: '2026-08-01' };
    const entries = timeline(
      '2026-03-26',
      [{ ...lesson, day: 1 }],
      [],
      [dayOff, far],
    );
    expect(at(entries, '2026-03-26T12:00')?.note).toBeUndefined();
    expect(at(entries, '2026-03-27T12:00')?.note?.text).toBe('Spring Break');
    expect(at(entries, '2026-03-27T12:00')?.rows).toHaveLength(1);
  });
});

describe('upcoming tasks', () => {
  it('uses the school day and keeps an individual date range until it closes', () => {
    const task = {
      id: 'a',
      title: 'Read',
      subjectName: 'Literature',
      dueDate: '2026-03-26T23:30:00Z',
    };
    const { entries } = taskTimeline(context, [
      {
        ...task,
        id: 'b',
        dueDate: '2026-03-28T07:00:00Z',
        individualDates: { latestDate: '2026-03-29', inLessons: true },
      },
      task,
      { ...task, id: 'old', dueDate: '2026-03-26T13:00:00Z' },
    ]);
    expect(entries[0]?.rows).toHaveLength(2);
    expect(entries[0]?.rows?.[0]).toMatchObject({
      title: 'Read',
      detail: 'Literature',
      label: 'tasks.sections.today',
    });
    expect(entries[0]?.rows?.[0]?.path).toContain('"taskId":"a"');
    expect(entries[1]?.rows).toHaveLength(1);
    expect(entries[2]?.rows).toHaveLength(1);
    expect(entries[3]?.rows).toHaveLength(0);
    expect(entries.at(-1)?.expired).toBe(true);
  });
});
