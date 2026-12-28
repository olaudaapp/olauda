import type { MinuteRange } from '@/modules/schedule/utils/slotTimes';
import { areHolidays, type FreeDays } from '@/modules/schedule/utils/freeDays';
import {
  addDays,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import type {
  HomeGreetingGroup,
  HomeModule,
  HomeMoment,
  HomeMomentKind,
} from '@/modules/home/types';

/** Before this hour, the night still belongs to the day before. */
const NIGHT_END_HOUR = 5;
const NIGHT_START_HOUR = 22;
const EVENING_START_HOUR = 18;
/** Where no lesson tells, an exam tomorrow becomes the topic from here on. */
const EXAM_EVE_START_HOUR = 14;

/** A gap between lessons this long is free time, a shorter one a break. */
const FREE_PERIOD_MIN_MINUTES = 40;

/** Far enough ahead to start studying for an exam. */
const EXAM_NEAR_DAYS = 7;
/** An exam this close goes ahead of everything else. */
const EXAM_PRESSING_DAYS = 2;
/** The exams worth reviewing for in the holidays, counted from their end. */
const EXAM_AFTER_HOLIDAYS_DAYS = 14;

/** Away for this long, a member finds what is new first. */
const LONG_AWAY_DAYS = 7;

export interface HomeDay {
  /** YYYY-MM-DD */
  date: string;
  hasSchool: boolean;
  /** When the member's lessons that take place are, earliest first. */
  lessons: readonly MinuteRange[];
}

export interface HomeFacts {
  now: Date;
  hasTimetable: boolean;
  /** The timetable could not be loaded, so there may well be one. */
  timetableFailed: boolean;
  /** False until the member picked their courses, as any lesson may be another's. */
  knowsOwnLessons: boolean;
  today: HomeDay;
  tomorrow: HomeDay;
  /** The free days today or tomorrow lies in; null if there is school on it. */
  freeDays: FreeDays | null;
  freeDaysFromTomorrow: FreeDays | null;
  /** The member's next exam, unless it is over. */
  exam: { id: string; date: string } | null;
  /** An exam of the member took place today and is over. */
  examDone: boolean;
  isDalton: boolean;
  /** When the member last had home open, before this visit. */
  lastVisit: Date | null;
  /** Whether others added tasks since the last visit. */
  hasNewTasks: boolean;
  /** Whether the group's setup is unfinished and the member can go on with it. */
  needsSetup: boolean;
  /** Whether the member is the only one in the group so far. */
  isAlone: boolean;
}

type SchoolPhase =
  'free' | 'before' | 'lesson' | 'break' | 'free_period' | 'after' | 'unknown';

const minutesOf = (now: Date) => now.getHours() * 60 + now.getMinutes();

const isNightAt = (now: Date) =>
  now.getHours() >= NIGHT_START_HOUR || now.getHours() < NIGHT_END_HOUR;

/** The day a member goes to bed for: until the early morning, that is today. */
const dayAheadOf = ({ now, today, tomorrow }: HomeFacts): HomeDay =>
  now.getHours() < NIGHT_END_HOUR ? today : tomorrow;

/** The lesson or gap between lessons `now` is in, in minutes since midnight. */
export function currentLessonOrGap(
  { lessons }: HomeDay,
  now: Date,
): (MinuteRange & { isLesson: boolean }) | null {
  const minutes = minutesOf(now);
  const current = lessons.find(
    ({ start, end }) => start <= minutes && minutes < end,
  );
  if (current) return { ...current, isLesson: true };
  const next = lessons.find(({ start }) => start > minutes);
  const previous = lessons.findLast(({ end }) => end <= minutes);
  return next && previous
    ? { start: previous.end, end: next.start, isLesson: false }
    : null;
}

/** Unknown rather than guessed, so home never claims that school is over while it may not be. */
function schoolPhaseOf(facts: HomeFacts): SchoolPhase {
  const { now, today, hasTimetable, knowsOwnLessons } = facts;
  if (!today.hasSchool) return 'free';
  if (!hasTimetable) {
    return now.getHours() < EVENING_START_HOUR ? 'unknown' : 'after';
  }
  const current = currentLessonOrGap(today, now);
  if (current && !knowsOwnLessons) return 'unknown';
  if (current?.isLesson) return 'lesson';
  if (current) {
    return current.end - current.start >= FREE_PERIOD_MIN_MINUTES
      ? 'free_period'
      : 'break';
  }
  const first = today.lessons[0];
  return first && minutesOf(now) < first.start ? 'before' : 'after';
}

const isInHolidays = (free: FreeDays | null) => !!free && areHolidays(free);

function momentKindOf(facts: HomeFacts): HomeMomentKind {
  const { now, today, tomorrow, exam, freeDays, freeDaysFromTomorrow } = facts;
  const phase = schoolPhaseOf(facts);
  const isNight = isNightAt(now);
  const isDayDone = phase === 'after' || phase === 'free';
  const dayAhead = dayAheadOf(facts);
  const isExamNext =
    isDayDone || (phase === 'unknown' && now.getHours() >= EXAM_EVE_START_HOUR);

  // With school again tomorrow, the holidays are as good as over.
  if (isInHolidays(freeDays) && today.date !== freeDays?.end) return 'holidays';

  if (isNight && exam?.date === dayAhead.date) return 'exam_night';
  if (exam?.date === today.date) return 'exam_day';
  if (exam?.date === tomorrow.date && isExamNext) return 'exam_eve';

  if (isInHolidays(freeDays)) return 'holidays_end';
  if (isInHolidays(freeDaysFromTomorrow) && isDayDone) return 'holidays_start';

  if (isNight && dayAhead.hasSchool) return 'night';
  if (phase === 'lesson' && facts.isDalton) return 'dalton';
  if (phase === 'lesson' || phase === 'break' || phase === 'free_period') {
    return phase;
  }
  if (phase === 'before') return 'morning';

  // From here on, nothing is on that could not wait.
  if (
    facts.lastVisit &&
    addDays(facts.lastVisit, LONG_AWAY_DAYS).getTime() <= now.getTime()
  ) {
    return 'welcome_back';
  }
  if (phase === 'unknown') return 'any_time';

  const isEvening = now.getHours() >= EVENING_START_HOUR;
  if (tomorrow.hasSchool && phase === 'after') {
    return isEvening ? 'evening' : 'afternoon';
  }
  const free = freeDays ?? freeDaysFromTomorrow;
  const isWeekend = !!free && free.schoolDaysOff === 0;
  if (tomorrow.hasSchool && isEvening) {
    return isWeekend ? 'week_ahead' : 'evening';
  }
  return isWeekend ? 'weekend' : 'day_off';
}

const dateAfter = (date: string, days: number) =>
  isoDate(addDays(parseIsoDate(date), days));

/** The exam as long as it is close enough to matter by now. */
function examWithin(facts: HomeFacts, lastDate: string) {
  return facts.exam && facts.exam.date <= lastDate ? facts.exam : null;
}

function modulesOf(kind: HomeMomentKind, facts: HomeFacts): HomeModule[] {
  const { now, today, tomorrow, freeDays, freeDaysFromTomorrow } = facts;
  const holidaysEnd = (freeDays ?? freeDaysFromTomorrow)?.end ?? today.date;
  const exam =
    kind === 'holidays' || kind === 'holidays_start'
      ? examWithin(facts, dateAfter(holidaysEnd, EXAM_AFTER_HOLIDAYS_DAYS))
      : examWithin(facts, dateAfter(today.date, EXAM_NEAR_DAYS));
  const isExamPressing =
    !!exam && exam.date <= dateAfter(today.date, EXAM_PRESSING_DAYS);

  const examModule = ({ withNotes }: { withNotes: boolean }): HomeModule[] =>
    exam ? [{ kind: 'exam', examId: exam.id, withNotes }] : [];
  const examToReviewFor = examModule({ withNotes: true });
  const examReminder = examModule({ withNotes: false });
  /** For the moments without the exam, which stays among their tasks. */
  const allTasks = (
    options: Omit<HomeModule & { kind: 'tasks' }, 'kind'> = {},
  ): HomeModule => ({ kind: 'tasks', ...options });
  const tasks: typeof allTasks = (options) =>
    allTasks({ excludedId: exam?.id, ...options });
  const day = ({ date }: HomeDay): HomeModule => ({ kind: 'day', date });
  const nextLesson: HomeModule = { kind: 'next_lesson' };
  const changes: HomeModule = { kind: 'changes' };
  const notesOfToday: HomeModule = {
    kind: 'notes',
    since: parseIsoDate(today.date),
  };
  const dayAhead = dayAheadOf(facts);
  /** In the last lesson, the next one is not today and can wait. */
  const nextLessonToday = today.lessons.some(
    ({ start }) => start > minutesOf(now),
  )
    ? [nextLesson]
    : [];

  switch (kind) {
    case 'holidays':
    case 'holidays_start':
      return [...examToReviewFor, tasks({ afterHolidays: holidaysEnd })];
    case 'holidays_end':
      return [
        tasks({ dueBy: tomorrow.date, onlyDue: true }),
        day(tomorrow),
        ...examReminder,
      ];
    case 'exam_eve':
    case 'exam_night':
      return [
        ...examToReviewFor,
        tasks({ dueBy: dayAhead.date, onlyDue: true }),
        changes,
      ];
    case 'exam_day':
      return [
        ...examToReviewFor,
        day(today),
        tasks({ dueBy: today.date, onlyDue: true }),
      ];
    case 'morning':
      return [day(today), allTasks({ dueBy: today.date })];
    case 'lesson':
      return [...nextLessonToday, allTasks({ dueBy: tomorrow.date })];
    case 'break':
      return [nextLesson, allTasks({ dueBy: today.date })];
    case 'free_period':
      return [allTasks({ dueBy: tomorrow.date }), nextLesson];
    case 'dalton':
      return [{ kind: 'dalton_tasks' }, ...nextLessonToday];
    case 'afternoon': {
      const dueTasks = tasks({ dueBy: tomorrow.date });
      if (!exam) return [dueTasks, notesOfToday, changes];
      return isExamPressing
        ? [...examToReviewFor, dueTasks, changes]
        : [dueTasks, ...examReminder, changes];
    }
    case 'evening':
      return [
        tasks({ dueBy: tomorrow.date, onlyDue: !!exam }),
        day(tomorrow),
        ...examReminder,
      ];
    case 'night':
      return [day(dayAhead), allTasks({ dueBy: dayAhead.date, onlyDue: true })];
    case 'weekend':
    case 'day_off':
      return isExamPressing
        ? [...examToReviewFor, tasks(), changes]
        : [tasks(), ...examReminder, changes];
    case 'week_ahead':
      return [
        allTasks({ dueBy: tomorrow.date, onlyDue: true }),
        day(tomorrow),
        {
          kind: 'week',
          from: dateAfter(tomorrow.date, 1),
          to: dateAfter(tomorrow.date, 6),
        },
      ];
    case 'welcome_back':
      return facts.hasNewTasks && facts.lastVisit
        ? [
            { kind: 'new_tasks', since: facts.lastVisit },
            { kind: 'notes', since: facts.lastVisit },
            nextLesson,
          ]
        : [tasks(), ...examReminder, nextLesson];
    case 'any_time':
      return [tasks(), ...examReminder, nextLesson];
  }
}

/** Holidays and nights before an exam are no time to set anything up. */
const CALM_MOMENTS: ReadonlySet<HomeMomentKind> = new Set([
  'holidays',
  'holidays_start',
  'exam_night',
  'night',
]);

/**
 * Without lessons to show, the tasks stay even while nothing is due soon, so
 * the page is never empty. The next lesson's place is also where a timetable
 * that failed to load can be loaded again.
 */
function withoutTimetable(
  modules: readonly HomeModule[],
  offersRetry: boolean,
): HomeModule[] {
  const adapted = modules
    .filter(({ kind }) => kind !== 'next_lesson' && kind !== 'day')
    .map((module) =>
      module.kind === 'tasks' ? { ...module, onlyDue: false } : module,
    );
  return offersRetry ? [...adapted, { kind: 'next_lesson' }] : adapted;
}

/**
 * A new group is of little use before it is set up and the others are in it,
 * so that goes ahead of everything, at any time. A group that gets along
 * without a schedule finds it below the rest.
 */
function withSetup(
  modules: readonly HomeModule[],
  { isAlone }: HomeFacts,
  isCalm: boolean,
): HomeModule[] {
  if (isAlone) return [{ kind: 'setup' }, ...modules];
  return isCalm ? [...modules] : [...modules, { kind: 'setup' }];
}

const HOMEWORK_MOMENTS: ReadonlySet<HomeMomentKind> = new Set([
  'break',
  'free_period',
  'dalton',
  'afternoon',
  'evening',
  'exam_day',
  'exam_eve',
  'weekend',
  'day_off',
  'any_time',
]);

/** What home shows at this moment, sorted by what the member needs first. */
export function homeMomentOf(facts: HomeFacts): HomeMoment {
  const kind = momentKindOf(facts);
  const isCalm = CALM_MOMENTS.has(kind);
  const usualModules = modulesOf(kind, facts);
  const modules = facts.hasTimetable
    ? usualModules
    : withoutTimetable(usualModules, facts.timetableFailed && !isCalm);
  return {
    kind,
    modules: facts.needsSetup ? withSetup(modules, facts, isCalm) : modules,
    asksForHomework: HOMEWORK_MOMENTS.has(kind),
  };
}

/**
 * The groups a greeting is picked from. What makes the day special goes ahead
 * of what the moment is like every time. A lesson has none, since home cannot
 * know why a member looks at it during one.
 */
export function greetingGroupsOf(
  kind: HomeMomentKind,
  facts: HomeFacts,
): HomeGreetingGroup[] {
  const { now, freeDaysFromTomorrow } = facts;
  if (
    kind === 'any_time' ||
    kind === 'lesson' ||
    kind === 'dalton' ||
    kind === 'exam_day'
  ) {
    return [];
  }
  if (kind === 'morning') {
    if (isInHolidays(freeDaysFromTomorrow)) return ['last_day'];
    if (now.getDay() === 1) return ['morning', 'monday'];
    if (freeDaysFromTomorrow) return ['morning', 'before_day_off'];
  }
  const isRelaxed = kind === 'afternoon' || kind === 'evening';
  if (facts.examDone && (isRelaxed || kind === 'weekend')) return ['exam_done'];
  return [kind];
}

/**
 * How often a moment's own lines are picked over the well-known taglines: more
 * where they tell something or the moment is rare, less where the same few
 * would come round every day.
 */
const OWN_LINE_SHARE: Readonly<
  Record<Exclude<HomeMomentKind, 'exam_day'>, number>
> = {
  morning: 0.5,
  free_period: 0.5,
  holidays_start: 0.5,
  holidays_end: 0.4,
  exam_eve: 0.4,
  exam_night: 0.4,
  welcome_back: 0.4,
  break: 0.3,
  night: 0.3,
  week_ahead: 0.3,
  evening: 0.2,
  weekend: 0.2,
  day_off: 0.2,
  holidays: 0.2,
  afternoon: 0.15,
  lesson: 0,
  dalton: 0,
  any_time: 0,
};

/** Where the greeting is picked from; null for none at all. */
export function greetingSourceOf(
  kind: HomeMomentKind,
  random: () => number = Math.random,
): 'moment' | 'taglines' | null {
  // The exam itself comes first, for a quick look at what it is about.
  if (kind === 'exam_day') return null;
  return random() < OWN_LINE_SHARE[kind] ? 'moment' : 'taglines';
}
