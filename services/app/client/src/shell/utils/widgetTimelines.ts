import type { RouteLocationNamedRaw } from 'vue-router';
import { localizedName } from '@/common/utils/localizedName';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import type {
  Holiday,
  Lesson,
  ScheduleConfig,
  Substitution,
} from '@/modules/schedule/types';
import {
  daysBetween,
  holidayOn,
  isSchoolHolidays,
} from '@/modules/schedule/utils/holidays';
import { lessonDisplayName } from '@/modules/schedule/utils/lesson';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { withSubstitutions } from '@/modules/schedule/utils/substitutions';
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
  t: (key: string) => string;
  te: (key: string) => boolean;
  path: (route: RouteLocationNamedRaw) => string;
}

interface WidgetRow {
  title: string;
  detail: string;
  label: string;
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
  expired?: boolean;
}

export interface WidgetTimeline {
  timeZone: string;
  entries: WidgetEntry[];
}

const MAX_ROWS = 5;
const HOLIDAY_DAYS = 120;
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
  const format = new Intl.DateTimeFormat(context.locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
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

export interface WidgetWeek {
  monday: string;
  changes: readonly Substitution[];
}

export function scheduleTimeline(
  context: WidgetContext,
  lessons: readonly Lesson[],
  config: ScheduleConfig,
  weeks: readonly WidgetWeek[],
  holidays: readonly Holiday[],
): WidgetTimeline {
  const { groupId, today, schoolDays, timeZone, locale, t, te, path } = context;
  const time = new Intl.DateTimeFormat(context.clockLocale ?? locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  const events = weeks
    .flatMap(({ monday, changes }) =>
      withSubstitutions(lessons, changes).flatMap((lesson) => {
        if (lesson.cancelled || lesson.outsideCourseSelection) return [];
        // Lessons on a day turned off are kept, unseen, until it is back.
        if (!schoolDays.includes(lesson.day)) return [];
        const date = isoDate(addDays(parseIsoDate(monday), lesson.day - 1));
        if (date < today || holidayOn(holidays, date)) return [];
        const { start, end } = lessonMinutes(config, lesson);
        return [
          {
            date,
            start: date + 'T' + formatTimeOfDay(start),
            end: date + 'T' + formatTimeOfDay(end),
            row: {
              title: lessonDisplayName(lesson, t, te),
              detail: lesson.room ?? '',
              label: time.formatRange(start * 60_000, end * 60_000),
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
    const remaining = events.filter((event) => event.end > at);
    const date = remaining[0]?.date;
    if (!date) {
      entries.push({ at, path: schedulePath(context) });
      break;
    }
    entries.push({
      at,
      path: schedulePath(context, date),
      heading: dayLabel(context, date, at.slice(0, 10)),
      rows: remaining
        .filter((event) => event.date === date)
        .slice(0, MAX_ROWS)
        .map((event) => ({ ...event.row, active: event.start <= at })),
    });
  }
  entries.push({
    at: midnight(isoDate(until)),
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
  checked: ReadonlySet<string>,
): WidgetTimeline {
  const { groupId, timeZone, t, te, path } = context;
  const list = path({ name: 'group-tasks', params: { groupId } });
  const open = tasks
    .filter((task) => !checked.has(task.id))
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
