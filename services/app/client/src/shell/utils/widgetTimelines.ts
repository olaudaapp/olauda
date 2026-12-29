import type { RouteLocationNamedRaw } from 'vue-router';
import { localizedName } from '@/common/utils/localizedName';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import type { Holiday, Schedule, Substitution } from '@/modules/schedule/types';
import {
  daysBetween,
  holidayOn,
  isSchoolHolidays,
} from '@/modules/schedule/utils/holidays';
import { lessonDisplayName } from '@/modules/schedule/utils/lesson';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import { timesOn } from '@/modules/schedule/utils/timetables';
import {
  addDays,
  DAYS_PER_WEEK,
  isoDate,
  mondayOf,
  parseIsoDate,
  weekdayOf,
} from '@/modules/schedule/utils/weekday';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';

export interface WidgetContext {
  groupId: string;
  timeZone: string;
  /** A calendar date in the school's time zone. */
  today: string;
  /** The weekdays the group has school on, numbered from Monday = 1. */
  schoolDays: readonly number[];
  locale: string;
  clockLocale?: string;
  t: (key: string, values?: Record<string, unknown>, plural?: number) => string;
  te: (key: string) => boolean;
  path: (route: RouteLocationNamedRaw) => string;
}

interface WidgetRow {
  title: string;
  detail: string;
  label: string;
  /** A lesson's start alone, where its whole time leaves no room for the subject. */
  start?: string;
  path: string;
  active?: boolean;
}

interface WidgetEntry {
  /** School wall time. The OS schedules it in the group's zone, even while travelling. */
  at: string;
  path: string;
  heading?: string;
  rows?: WidgetRow[];
  days?: number;
  detail?: string;
  /** School holidays, which say more than the lessons after them. */
  holidays?: {
    title: string;
    detail: string;
    /** The countdown to the first day back, for sizes with room for a large one. */
    days: number;
    back: string;
    date: string;
  };
  /** What is worth knowing ahead, such as an exam tomorrow. */
  note?: { text: string; path: string };
  expired?: boolean;
}

export interface WidgetTimeline {
  timeZone: string;
  entries: WidgetEntry[];
}

const MAX_ROWS = 5;
const HOLIDAY_DAYS = 120;
/** An exam this close is worth a line of its own. */
const EXAM_NOTE_DAYS = 7;
/** Holidays further away than this are nothing to look forward to yet. */
const HOLIDAYS_NOTE_DAYS = 30;
const midnight = (day: string) => day + 'T00:00';

function dayLabel(context: WidgetContext, day: string, today: string) {
  if (day === today) return context.t('tasks.sections.today');
  if (day === isoDate(addDays(parseIsoDate(today), 1)))
    return context.t('tasks.sections.tomorrow');
  return new Intl.DateTimeFormat(context.locale, {
    month: 'short',
    day: 'numeric',
  }).format(parseIsoDate(day));
}

const schedulePath = ({ groupId, path }: WidgetContext, date?: string) =>
  path({ name: 'group-schedule', params: { groupId }, query: { date } });

const countdownDate = (locale: string) =>
  new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

/** When school resumes, a public holiday or a second break can extend the weekend. */
function firstDayBack(
  end: string,
  holidays: readonly Holiday[],
  schoolDays: readonly number[],
) {
  let day = addDays(parseIsoDate(end), 1);
  while (true) {
    const holiday = holidayOn(holidays, isoDate(day));
    if (holiday) day = addDays(parseIsoDate(holiday.endDate), 1);
    else if (!schoolDays.includes(weekdayOf(day))) day = addDays(day, 1);
    else return isoDate(day);
  }
}

export function holidayTimeline(
  context: WidgetContext,
  holidays: readonly Holiday[],
  hasRegion = true,
): WidgetTimeline {
  const school = holidays
    .filter(isSchoolHolidays)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  // A group without a region can still have added holidays of its own.
  if (!hasRegion && !school.length) {
    return {
      timeZone: context.timeZone,
      entries: [
        {
          at: midnight(context.today),
          heading: context.t('groups.settings.region.missing'),
          path: context.path({
            name: 'group-admin',
            params: {
              groupId: context.groupId,
              tab: 'general',
              subTab: 'region',
            },
          }),
        },
      ],
    };
  }
  const targets = school.flatMap((holiday) => [
    {
      date: holiday.startDate,
      name: localizedName(holiday.name, context.locale),
    },
    {
      date: firstDayBack(holiday.endDate, holidays, context.schoolDays),
      name: context.t('schedule.back_to_school'),
    },
  ]);
  const format = countdownDate(context.locale);
  const entries: WidgetEntry[] = [];
  let day = parseIsoDate(context.today);
  // Keep the countdown working offline through a whole summer break.
  for (let offset = 0; offset < HOLIDAY_DAYS; offset++, day = addDays(day, 1)) {
    const date = isoDate(day);
    const target = targets.find((t) => t.date > date);
    if (!target) {
      entries.push({ at: midnight(date), path: schedulePath(context) });
      return { timeZone: context.timeZone, entries };
    }
    const start = parseIsoDate(target.date);
    entries.push({
      at: midnight(date),
      path: schedulePath(context, target.date),
      heading: target.name,
      detail: format.format(start),
      days: daysBetween(date, target.date),
    });
  }
  entries.push({
    at: midnight(isoDate(day)),
    path: schedulePath(context),
    expired: true,
  });
  return { timeZone: context.timeZone, entries };
}

/** The holidays there is no more school before, from the end of the last school day on. */
function holidaysAhead(
  { schoolDays, locale, t }: WidgetContext,
  holidays: readonly Holiday[],
  day: string,
): WidgetEntry['holidays'] {
  const back = firstDayBack(day, holidays, schoolDays);
  const current = holidays.find(
    (holiday) =>
      isSchoolHolidays(holiday) &&
      holiday.startDate < back &&
      // The weekend after them still belongs to them.
      firstDayBack(holiday.endDate, holidays, schoolDays) === back,
  );
  if (!current) return undefined;
  const count = daysBetween(day, back);
  return {
    title: localizedName(current.name, locale),
    detail: t('schedule.school_starts_in', { count }, count),
    days: count,
    back: t('schedule.back_to_school'),
    date: countdownDate(locale).format(parseIsoDate(back)),
  };
}

export type WidgetExam = Pick<Task, 'id' | 'subjectName' | 'dueDate'>;

function noteOn(
  context: WidgetContext,
  day: string,
  exams: readonly WidgetExam[],
  holidays: readonly Holiday[],
  /** Without lessons left, an exam of the day is over. */
  hasLessonsLeft: boolean,
): WidgetEntry['note'] {
  const { groupId, timeZone, schoolDays, locale, t, te, path } = context;
  const [exam] = exams
    .map((task) => ({
      task,
      days: daysBetween(day, schoolDayOf(new Date(task.dueDate), timeZone)),
    }))
    .filter(
      ({ days }) => days >= (hasLessonsLeft ? 0 : 1) && days <= EXAM_NOTE_DAYS,
    )
    .sort((a, b) => a.days - b.days);
  if (exam) {
    const { task, days } = exam;
    const subject = subjectLabel(task.subjectName, t, te);
    return {
      text: t('tasks.exam_starts_in', { count: days, subject }, days),
      path: path({ name: 'group-task', params: { groupId, taskId: task.id } }),
    };
  }
  const today = holidayOn(holidays, day);
  if (today && schoolDays.includes(weekdayOf(parseIsoDate(day)))) {
    return {
      text: localizedName(today.name, locale),
      path: schedulePath(context, day),
    };
  }
  const next = holidays
    .filter((holiday) => isSchoolHolidays(holiday) && holiday.startDate > day)
    .map((holiday) => holiday.startDate)
    .sort()[0];
  if (!next) return undefined;
  const count = daysBetween(day, next);
  if (count > HOLIDAYS_NOTE_DAYS) return undefined;
  return {
    text: t('schedule.holidays_start_in', { count }, count),
    path: schedulePath(context, next),
  };
}

export interface WidgetWeek {
  monday: string;
  changes: readonly Substitution[];
}

export function scheduleTimeline(
  context: WidgetContext,
  schedule: Schedule,
  weeks: readonly WidgetWeek[],
  holidays: readonly Holiday[],
  exams: readonly WidgetExam[] = [],
): WidgetTimeline {
  const { groupId, today, schoolDays, timeZone, locale, t, te, path } = context;
  const time = new Intl.DateTimeFormat(context.clockLocale ?? locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  const events = weeks
    .flatMap(({ monday, changes }) =>
      lessonsOfWeek(schedule, monday, changes).flatMap((lesson) => {
        if (lesson.cancelled || lesson.outsideCourseSelection) return [];
        // Lessons on a day turned off are kept, unseen, until it is back.
        if (!schoolDays.includes(lesson.day)) return [];
        const date = isoDate(addDays(parseIsoDate(monday), lesson.day - 1));
        if (date < today || holidayOn(holidays, date)) return [];
        const { start, end } = lessonMinutes(timesOn(schedule, date), lesson);
        return [
          {
            date,
            start: date + 'T' + formatTimeOfDay(start),
            end: date + 'T' + formatTimeOfDay(end),
            row: {
              title: lessonDisplayName(lesson, t, te),
              detail: lesson.room ?? '',
              label: time.formatRange(start * 60_000, end * 60_000),
              start: time.format(start * 60_000),
              path: path(scheduleLessonRoute(groupId, date, lesson.id)),
            },
          },
        ];
      }),
    )
    .sort((a, b) => a.start.localeCompare(b.start));

  // A school day stays together. The moment its final lesson ends, show the next one.
  const until = addDays(
    mondayOf(parseIsoDate(today)),
    weeks.length * DAYS_PER_WEEK,
  );
  const changes = new Set(events.flatMap((event) => [event.start, event.end]));
  for (let day = parseIsoDate(today); day < until; day = addDays(day, 1)) {
    changes.add(midnight(isoDate(day)));
  }
  const entries: WidgetEntry[] = [];
  for (const at of [...changes].sort()) {
    const day = at.slice(0, 10);
    const remaining = events.filter((event) => event.end > at);
    const date = remaining[0]?.date;
    const isSoon = !!date && date <= isoDate(addDays(parseIsoDate(day), 1));
    const ahead = isSoon ? undefined : holidaysAhead(context, holidays, day);
    // The holidays' own line says how long they last.
    const note = noteOn(
      context,
      day,
      exams,
      ahead ? [] : holidays,
      date === day,
    );
    entries.push({
      at,
      ...(note && { note }),
      // Lessons that are days away say nothing during the holidays.
      ...(ahead
        ? { path: schedulePath(context), holidays: ahead }
        : {
            path: schedulePath(context, date),
            ...(date && {
              heading: dayLabel(context, date, day),
              rows: remaining
                .filter((event) => event.date === date)
                .slice(0, MAX_ROWS)
                .map((event) => ({ ...event.row, active: event.start <= at })),
            }),
          }),
    });
  }
  // Holidays outlast the weeks known here, and nobody opens the app during them.
  let end = until;
  for (let offset = 0; offset < HOLIDAY_DAYS; offset++) {
    const ahead = holidaysAhead(context, holidays, isoDate(end));
    if (!ahead) break;
    entries.push({
      at: midnight(isoDate(end)),
      path: schedulePath(context),
      holidays: ahead,
    });
    end = addDays(end, 1);
  }
  entries.push({
    at: midnight(isoDate(end)),
    path: schedulePath(context),
    expired: true,
  });
  return { timeZone, entries };
}

type WidgetTask = Pick<
  Task,
  'id' | 'title' | 'subjectName' | 'dueDate' | 'individualDates'
>;

/** Upcoming work stays visible through its due day, including an exam's last possible day. */
export function taskTimeline(
  context: WidgetContext,
  tasks: readonly WidgetTask[],
): WidgetTimeline {
  const { groupId, timeZone, t, te, path } = context;
  const list = path({ name: 'group-tasks', params: { groupId } });
  const open = tasks
    .map((task) => ({
      task,
      date: schoolDayOf(new Date(task.dueDate), timeZone),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const entries: WidgetEntry[] = [];
  const format = new Intl.DateTimeFormat(context.locale, {
    month: 'short',
    day: 'numeric',
  });
  let day = parseIsoDate(context.today);
  for (
    let offset = 0;
    offset < DAYS_PER_WEEK;
    offset++, day = addDays(day, 1)
  ) {
    const today = isoDate(day);
    const rows = open
      .filter(
        ({ task, date }) => (task.individualDates?.latestDate ?? date) >= today,
      )
      .slice(0, MAX_ROWS)
      .map(({ task, date }) => {
        const last = task.individualDates?.latestDate;
        return {
          title: task.title,
          detail: subjectLabel(task.subjectName, t, te),
          label:
            last && last > date
              ? format.formatRange(parseIsoDate(date), parseIsoDate(last))
              : dayLabel(context, date, today),
          path: path({
            name: 'group-task',
            params: { groupId, taskId: task.id },
          }),
        };
      });
    entries.push({ at: midnight(today), path: list, rows });
  }
  entries.push({ at: midnight(isoDate(day)), path: list, expired: true });
  return { timeZone, entries };
}
