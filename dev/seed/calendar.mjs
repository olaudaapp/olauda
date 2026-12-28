/* Days and lessons around now. `process.env.TZ` is Berlin, as the groups are. */

const pad = (value) => String(value).padStart(2, '0');

export const isoDay = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Midnight `days` after `date`; goes by the calendar, not by 24 hours. */
export const addDays = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const atMinute = (day, minutes) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);

/** 1 for Monday to 7 for Sunday, as lessons count. */
export const weekday = (date) => date.getDay() || 7;

export const mondayOf = (date) => addDays(date, 1 - weekday(date));

/** The Monday of the week people look at: from Saturday on the next one. */
export const currentMonday = (now) =>
  weekday(now) > 5 ? addDays(mondayOf(now), 7) : mondayOf(now);

const WEEK_MS = 7 * 24 * 3_600_000;

/** Whether a date's week is an A or a B week, from a group's `abWeeks`. */
export function abWeekOf(date, abWeeks) {
  const { from, week } =
    abWeeks.findLast((start) => start.from <= isoDay(date)) ?? abWeeks[0];
  // Rounded, as clock changes make some weeks an hour short or long.
  const weeks = Math.round(
    (mondayOf(date) - new Date(`${from}T00:00`)) / WEEK_MS,
  );
  return weeks % 2 === 0 ? week : week === 'A' ? 'B' : 'A';
}

export function slotStart(config, day, slot) {
  const [hours, minutes] = config.startTime.split(':').map(Number);
  const breaks = config.dayBreaks[day] ?? config.breaks;
  let start = hours * 60 + minutes;
  for (let before = 1; before < slot; before++) {
    start += config.lessonDurationMins + (breaks[before] ?? 0);
  }
  return start;
}

/**
 * The days `lessons` take place on, `count` of them: ahead of `now`, or
 * going back from it. Each comes with the first lesson of its day.
 */
export function occurrences(
  lessons,
  now,
  count,
  { past = false, abWeeks } = {},
) {
  const found = [];
  if (lessons.length === 0) return found;
  for (let days = past ? -1 : 1; found.length < count; days += past ? -1 : 1) {
    const date = addDays(now, days);
    const lesson = lessons
      .filter(
        (l) =>
          l.day === weekday(date) &&
          (!l.abWeek || l.abWeek === abWeekOf(date, abWeeks)),
      )
      .sort((a, b) => a.slot - b.slot)[0];
    if (lesson) found.push({ date, lesson });
  }
  return found;
}
