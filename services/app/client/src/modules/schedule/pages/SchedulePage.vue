<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  watch,
  onActivated,
  onMounted,
  useTemplateRef,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { CalendarOff, CalendarRange, History } from '@lucide/vue';
import {
  onBeforeRouteLeave,
  useRoute,
  useRouter,
  type RouteLocationRaw,
} from 'vue-router';
import ScheduleDayAgenda from '@/modules/schedule/components/ScheduleDayAgenda.vue';
import { useSplitView } from '@/common/composables/useViewport';
import { useInputMode } from '@/common/composables/useInputMode';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import { useDayTurnover } from '@/modules/schedule/composables/useDayTurnover';
import { useScheduleDayAgenda } from '@/modules/schedule/composables/useScheduleDayAgenda';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useScheduleLessonMenu } from '@/modules/schedule/composables/useScheduleLessonMenu';
import { useSubjectStore } from '@/modules/courses/stores/useSubjectStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupScheduleSettingsRoute } from '@/modules/groups/utils/routes';
import { useRecapCalendar } from '@/modules/recap/composables/useRecapCalendar';
import { recapRoute } from '@/modules/recap/utils/routes';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useScheduleMonthRange } from '@/modules/schedule/composables/useScheduleMonthRange';
import { useScheduleMonthZoom } from '@/modules/schedule/composables/useScheduleMonthZoom';
import { useWeekCache } from '@/modules/schedule/composables/useWeekCache';
import type {
  Lesson,
  LessonFreeTime,
  LessonGroup,
  ScheduleLayout,
  ScheduleNowLabel,
  ScheduleRow,
} from '@/modules/schedule/types';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import {
  deadlineLabelKey,
  deadlineTone,
  formatDeadlineCountdown,
  minutesUntilNextOpenDeadline,
  type ScheduleDeadline,
} from '@/modules/schedule/utils/deadlines';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { lessonRowsOf } from '@/modules/schedule/utils/layout';
import { breakMinutesBetween } from '@/modules/schedule/utils/breaks';
import {
  lessonGroupsByDay,
  lessonsSlotRange,
} from '@/modules/schedule/utils/lesson';
import {
  nowMarkerOf,
  type NowMarker,
  type RowSpan,
} from '@/modules/schedule/utils/nowMarker';
import {
  freeTimeMinutes,
  type MinuteRange,
} from '@/modules/schedule/utils/slotTimes';
import { useHolidayLabel } from '@/modules/schedule/composables/useHolidayLabel';

import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { isoDate, parseIsoDate } from '@/modules/schedule/utils/weekday';
import {
  dayOfDate,
  dayOfPage,
  pageBeside,
  pageInWeek,
  pageOf,
  weekOfPage,
} from '@/modules/schedule/utils/schedulePages';
import {
  monthIndexOf,
  monthRowOf,
  type MonthRow,
} from '@/modules/schedule/utils/monthWeeks';

import CoursePersonalizedViewNotice from '@/modules/courses/components/CoursePersonalizedViewNotice.vue';
import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleEmptyState from '@/modules/schedule/components/ScheduleEmptyState.vue';
import ScheduleBreakDivider from '@/modules/schedule/components/ScheduleBreakDivider.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';
import ScheduleCellSkeleton from '@/modules/schedule/components/ScheduleCellSkeleton.vue';
import ScheduleNowMarker from '@/modules/schedule/components/ScheduleNowMarker.vue';
import ScheduleFreeBlock from '@/modules/schedule/components/ScheduleFreeBlock.vue';
import ScheduleHolidayBlock from '@/modules/schedule/components/ScheduleHolidayBlock.vue';
import ScheduleWeekNav from '@/modules/schedule/components/ScheduleWeekNav.vue';
import ScheduleMonthView from '@/modules/schedule/components/ScheduleMonthView.vue';
import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';
import ScheduleLessonMenu from '@/modules/schedule/components/ScheduleLessonMenu.vue';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import {
  scrollPageToTop,
  useTabReselect,
} from '@/shell/composables/useTabReselect';

// Pages run on past the last school day into the following weeks, and back
// before the first.
const dayPager = useSchedulePager((page, direction) =>
  pageBeside(page, direction, schedule.schoolDaysOf),
);
const { hasPaged, selectedPage, goToPage, showPage, skipToPage } = dayPager;

const { days } = useScheduleDisplay();
const shownWeek = computed(() => weekOfPage(selectedPage.value));

const schedule = useSchedule(shownWeek, { includeDeadlines: true });
const {
  isPersonalized,
  hiddenLessonCount,
  lessons: scheduleLessons,
  memberSchedule,
  loadingLessons,
  lessonsLoadError,
  schoolDaysOf,
  everySchoolDay,
  timesOf,
  isShortDayOf,
  isFirstDayOfTimetable,
  scheduleOfWeek,
  now,
  minutesToday,
  todayWeek,
  todayPage,
  getDisplayName,
  defaultPage,
  dateOf,
  dateOfPage,
  pageOfDate,
  pageOfDay,
  abWeekOf,
  weekStartOf,
  formatDayDate,
  formatDayHeading,
  formatWeekMonth,
  formatDayInitials,
  substitutionsFailedFor,
  retrySubstitutions,
  holidayOf,
  holidaysFailedFor,
  retryHolidays,
} = schedule;

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);

const { settings, updateSetting } = usePageSettings('schedule');

function toggleNowMarkerTime() {
  void updateSetting(
    'nowMarkerTime',
    settings.value.nowMarkerTime === 'remaining' ? 'duration' : 'remaining',
  );
}

const ScheduleLessonPage = defineAsyncComponent(
  () => import('./ScheduleLessonPage.vue'),
);
const split = useSplitView();
// Touch swipes between weeks and opens the months from the page actions.
const { inputMode } = useInputMode();

const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
// Tells the lessons which course goes without saying.
void useSubjectStore().loadSubjects(groupId);

/*
 * Above the days lie the months, one page running on through the
 * years, which zoom into the day picked and back out of the day shown.
 */
const dayView = useTemplateRef('dayView');
const monthViewInstance = useTemplateRef('monthView');
const monthView = computed(() => {
  const el: unknown = monthViewInstance.value?.$el;
  return el instanceof HTMLElement ? el : null;
});
const zoom = useScheduleMonthZoom(dayView, monthView);
const showsMonths = computed(() => zoom.view.value === 'month');
const isZooming = computed(() => zoom.stage.value !== null);
const monthRange = useScheduleMonthRange(
  monthView,
  computed(() => showsMonths.value && !isZooming.value),
);
const todayDate = computed(() => isoDate(now.value));
/** Today's date on a calendar page, the SF Symbol for a "Today" without room. */
const todaySymbol = computed(() => `${now.value.getDate()}.calendar`);

onMounted(() =>
  monthRange.prepare(monthIndexOf(dateOfPage(selectedPage.value))),
);

async function openMonths() {
  const date = dateOfPage(selectedPage.value);
  // Turned around on the way, the months are already there.
  if (!isZooming.value) {
    await monthRange.include(monthIndexOf(date));
  }
  void zoom.openMonths(monthRowOf(date), isoDate(date));
}

function openMonthDay(date: string, row: MonthRow) {
  if (!zoom.canOpenDay(row)) return;
  skipToPage(pageOfDate(parseIsoDate(date)));
  void zoom.openDay(row, date);
}

/** Among the months, today's month comes into view; among the days, its day. */
async function showToday() {
  if (isZooming.value) return;
  if (!showsMonths.value) {
    void goToPage(defaultPage.value);
    return;
  }
  const month = monthIndexOf(now.value);
  await monthRange.include(month);
  monthRange.scrollToMonth(month, 'smooth');
}

// One movement per tap: a day scrolled down returns to its top first, and
// today comes with the next tap.
useTabReselect('group-schedule', () => {
  if (!showsMonths.value && window.scrollY > 0) scrollPageToTop();
  else void showToday();
});

const selectedDate = computed(() => isoDate(dateOfPage(selectedPage.value)));
const lessonId = computed(() =>
  split.value && route.name === 'group-schedule-lesson'
    ? String(route.params.lessonId)
    : undefined,
);
const {
  openTasksOn,
  groupHasTasks,
  notes,
  dayTasks,
  dayNotes,
  agendaLoading,
  agendaEmpty,
  taskError,
  noteError,
  retryTasks,
  retryNotes,
} = useScheduleDayAgenda(
  groupId,
  isPersonalized,
  selectedDate,
  computed(() => split.value && !lessonId.value),
);

/**
 * A blank line until the tasks have loaded, which holds its place rather than
 * claiming there are none, and nothing in a group without any task yet; then
 * the exams if any, and the open assignments, even none.
 */
const openTasksOf = (day: number, week: number) => {
  const date = isoDate(dateOf(day, week));
  const counts = openTasksOn(date);
  if (!counts) return ['\u00a0'];
  if (!groupHasTasks.value) return [];
  const assignments = t('tasks.open_count', counts.assignments);
  return counts.exams > 0
    ? [t('tasks.exam_count', counts.exams), assignments]
    : [assignments];
};

/** Whether it is an A or a B week; schools need not count one off, so not then. */
const abWeekLabelsOf = (day: number, week: number) => {
  const abWeek = holidayOf(day, week) ? null : abWeekOf(week);
  return abWeek ? [t(`schedule.ab_weeks.options.${abWeek}`)] : [];
};

/** What makes a day different from the one before, for the lessons it has. */
const specialsOf = (day: number, week: number) => [
  ...(isFirstDayOfTimetable(day, week) &&
  isoDate(dateOf(day, week)) >= todayDate.value
    ? [t('schedule.timetables.new')]
    : []),
  ...(isShortDayOf(day, week) && !holidayOf(day, week)
    ? [t('schedule.short_days.value')]
    : []),
];

const daySublinesOf = (day: number, week: number) => [
  ...specialsOf(day, week),
  ...abWeekLabelsOf(day, week),
  ...openTasksOf(day, week),
];

const selectedDay = computed(() => dayOfPage(selectedPage.value));

const pageOfQueryDate = (date: unknown) => {
  if (typeof date !== 'string') return null;
  const day = dayOfDate(weekStartOf(0), date);
  return day && pageOf(day.week, day.day);
};

/** A linked date counts as paged to, so the loaded lessons never move off it. */
const linkedPage = pageOfQueryDate(route.params.date ?? route.query.date);

if (linkedPage === null) showPage(defaultPage.value);
else skipToPage(linkedPage);

// A linked day may turn out to have no school once the timetables are known,
// or lose it later; the next one that has it shows instead.
watch(
  () =>
    !loadingLessons.value &&
    !schoolDaysOf(shownWeek.value).includes(selectedDay.value),
  (isMissing) => {
    if (isMissing) showPage(pageOfDate(dateOfPage(selectedPage.value)));
  },
  { immediate: true },
);

useDayTurnover({ selectedPage, defaultPage, today: todayDate }, () => {
  // A lesson open beside its day keeps that day.
  if (!lessonId.value) showPage(defaultPage.value);
});

const queryDate = computed(() =>
  showsMonths.value || selectedPage.value === defaultPage.value
    ? undefined
    : selectedDate.value,
);
// A widget can open a specific day while this schedule is already on screen.
watch(
  () => route.fullPath,
  () => {
    if (
      route.meta.navItem !== 'group-schedule' ||
      route.params.groupId !== groupId
    )
      return;
    if (!split.value && (route.name !== 'group-schedule' || !route.query.date))
      return;
    const linked = pageOfQueryDate(route.params.date ?? route.query.date);
    if (showsMonths.value) {
      if (linked === null || isZooming.value) return;
      zoom.view.value = 'day';
      scrollPageToTop();
    }
    const target = linked ?? defaultPage.value;
    if (target !== selectedPage.value) skipToPage(target);
  },
);

watch(
  [queryDate, selectedPage, showsMonths],
  ([date]) => {
    if (lessonId.value) {
      if (showsMonths.value || selectedDate.value !== route.params.date) {
        void router.replace({
          name: 'group-schedule',
          params: { groupId },
          query: { date },
        });
      }
    } else if (route.name === 'group-schedule' && route.query.date !== date) {
      void router.replace({ query: { ...route.query, date } });
    }
  },
  { flush: 'post' },
);

watch(loadingLessons, (loading) => {
  if (!loading && !hasPaged.value && !lessonId.value)
    showPage(defaultPage.value);
});

/** The days stay selected as the weeks change. */
const shiftWeek = (weeks: -1 | 1) =>
  skipToPage(
    pageInWeek(shownWeek.value + weeks, selectedDay.value, schoolDaysOf),
  );

type BreakRow = Extract<ScheduleRow, { kind: 'break' }>;
type DeadlineRow = Extract<ScheduleRow, { kind: 'deadline' }>;

interface Divider {
  key: string;
  kind: 'break' | 'dayEnd' | 'deadline';
  gridColumn: number;
  gridRow: number;
  label: string;
  to?: RouteLocationRaw;
  deadline?: ScheduleDeadline;
}

/** Free slots next to each other, sharing one cell that shows only its label. */
interface FreeBlock extends RowSpan {
  key: string;
  gridColumn: number;
  /**
   * By default from the lesson before to the lesson after, breaks around it
   * included; otherwise its slots alone.
   */
  time: MinuteRange;
  includesBreaks: boolean;
}

interface DayRows {
  dividers: Divider[];
  freeBlocks: FreeBlock[];
  /** The rows the day labels, once the lessons are known. */
  labelledRows?: ReadonlySet<number>;
  /** The labelled rows up to the day's end, which now passes in order. */
  timeline: ScheduleRow[];
}

/*
 * A day's breaks stop at the last lesson the member attends, where the
 * closing divider takes the place of the row that follows it. The schedule labels
 * only the rows its day fills: slots up to the last lesson shown and the rows
 * holding a divider.
 *
 * Filtered to the member's courses, the slots up to then without a lesson
 * read as free time; a break between two of them belongs to it and gets no
 * row on its day. Counting its breaks, free time also takes in the ones
 * right before and after it: the one before keeps its row, whose time is
 * where the free time starts, but no divider. Lessons cancelled before the
 * first or after the last one take a single row each.
 */
const rowsOfDay = (
  layout: ScheduleLayout,
  day: number,
  week: number,
  column: number,
): DayRows => {
  const breakDivider = (row: BreakRow): Divider => ({
    key: `break-${column}-${row.gridRow}`,
    kind: 'break',
    gridColumn: column,
    gridRow: row.gridRow,
    label: t('schedule.break', {
      minutes: row.durationMinsByDay.get(day),
    }),
  });
  const breakRows = layout.rows.filter(
    (row): row is BreakRow =>
      row.kind === 'break' && row.durationMinsByDay.has(day),
  );
  if (loadingLessons.value) {
    return {
      dividers: breakRows.map(breakDivider),
      freeBlocks: [],
      timeline: [],
    };
  }

  const {
    lastAttendedSlotByDay,
    lastShownSlotByDay,
    freeRunsOfDay,
    deadlinesByDay,
  } = scheduleOfWeek(week);
  const lastAttendedSlot = lastAttendedSlotByDay.get(day);
  const lastShownSlot = lastShownSlotByDay.get(day) ?? 0;
  const breaks = breakRows.filter(
    (row) => lastAttendedSlot !== undefined && row.afterSlot < lastAttendedSlot,
  );
  const dayEndRow = layout.rows.find(
    (row) =>
      (row.kind === 'break' || row.kind === 'dayEnd') &&
      row.afterSlot === lastAttendedSlot,
  )?.gridRow;

  const labelledRows = new Set(breaks.map((row) => row.gridRow));
  layout.rows.forEach((row) => {
    if (
      row.kind === 'cancelled' ||
      (row.kind === 'lesson' && row.slot <= lastShownSlot)
    ) {
      labelledRows.add(row.gridRow);
    }
  });

  const freeRuns = freeRunsOfDay(day);
  const breaksStartingFreeTime = new Set(
    freeRuns.map(({ firstSlot }) => firstSlot - 1),
  );
  const dividers = breaks
    .filter((row) => !breaksStartingFreeTime.has(row.afterSlot))
    .map(breakDivider);
  if (dayEndRow !== undefined) {
    labelledRows.add(dayEndRow);
    dividers.push({
      key: `day-end-${column}`,
      kind: 'dayEnd',
      gridColumn: column,
      gridRow: dayEndRow,
      label: t('schedule.day_end'),
    });
  }

  const deadlineRows = layout.rows.filter(
    (row): row is DeadlineRow => row.kind === 'deadline',
  );
  const occurrenceByMinute = new Map<number, number>();
  for (const deadline of deadlinesByDay.get(day) ?? []) {
    const occurrence = occurrenceByMinute.get(deadline.minutes) ?? 0;
    occurrenceByMinute.set(deadline.minutes, occurrence + 1);
    const row = deadlineRows.find(
      (candidate) =>
        candidate.minutes === deadline.minutes &&
        candidate.occurrence === occurrence,
    );
    if (!row) continue;
    labelledRows.add(row.gridRow);
    const subject = subjectLabel(deadline.task.subjectName, t, te);
    dividers.push({
      key: `deadline-${column}-${deadline.task.id}`,
      kind: 'deadline',
      gridColumn: column,
      gridRow: row.gridRow,
      label: t(`schedule.deadline.${deadlineLabelKey(deadline.task.type)}`, {
        subject,
      }),
      to: taskRoute(groupId, deadline.task.id),
      deadline,
    });
  }

  const timeline =
    dayEndRow === undefined
      ? []
      : layout.rows.filter(
          (row) =>
            (row.gridRow <= dayEndRow || row.kind === 'deadline') &&
            labelledRows.has(row.gridRow),
        );

  /** The row of a break free time takes in, which it then reaches over. */
  const swallowedBreakRow = (afterSlot: number) =>
    layout.rows.find(
      (row) => row.kind === 'break' && row.afterSlot === afterSlot,
    )?.gridRow;
  const freeBlocks = freeRuns.map(({ firstSlot, lastSlot }): FreeBlock => {
    const times = timesOf(day, week);
    const time = freeTimeMinutes(times, day, firstSlot, lastSlot);
    const lessonsMinutes =
      (lastSlot - firstSlot + 1) * times.lessonDurationMins;
    return {
      key: `free-${column}-${firstSlot}`,
      gridColumn: column,
      firstRow:
        swallowedBreakRow(firstSlot - 1) ?? layout.gridRowOfSlot(firstSlot),
      lastRow: swallowedBreakRow(lastSlot) ?? layout.gridRowOfSlot(lastSlot),
      time,
      includesBreaks: time.end - time.start > lessonsMinutes,
    };
  });

  return { dividers, freeBlocks, labelledRows, timeline };
};

const shownWeekLayout = computed(
  () => scheduleOfWeek(shownWeek.value).weekLayout,
);

const dayLayoutOf = (day: number, week: number) =>
  scheduleOfWeek(week).dayLayouts.get(day) ?? scheduleOfWeek(week).weekLayout;

const dayRowsOf = useWeekCache(
  (week) =>
    new Map(
      schoolDaysOf(week).map((day) => [
        day,
        rowsOfDay(dayLayoutOf(day, week), day, week, 2),
      ]),
    ),
);

const dividersOf = (day: number, week: number) =>
  dayRowsOf(week).get(day)?.dividers ?? [];

const labelledRowsOf = (day: number, week: number) =>
  dayRowsOf(week).get(day)?.labelledRows;

const lessonGroupsOfWeek = useWeekCache<ReadonlyMap<number, LessonGroup[]>>(
  (week) =>
    loadingLessons.value
      ? new Map()
      : lessonGroupsByDay(scheduleOfWeek(week).groupedLessons),
);

const { isRecapDay } = useRecapCalendar(schedule);
/** A school day that is over leads to what the group has from it. */
const hasRecap = (day: number, week: number) =>
  lessonGroupsOf(day, week).length > 0 &&
  isRecapDay(isoDate(dateOf(day, week)));

const { holidayLabel } = useHolidayLabel(now, days);
const holidayLabelsOf = (day: number, week: number) => {
  const holiday = holidayOf(day, week);
  return holiday ? [holidayLabel(holiday)] : [];
};

const freeBlocksOf = (day: number, week: number) =>
  dayRowsOf(week).get(day)?.freeBlocks ?? [];

const lessonGroupsOf = (day: number, week: number) =>
  lessonGroupsOfWeek(week).get(day) ?? [];

/** Where now falls on today's page. */
const todayMarker = computed(() => {
  const page = todayPage.value;
  if (page === null) {
    return null;
  }
  const week = todayWeek.value;
  const day = dayOfPage(page);
  const layout = dayLayoutOf(day, week);
  const cells: RowSpan[] = [
    ...lessonGroupsOf(day, week).map(({ lessons }) => {
      const { firstSlot, lastSlot } = lessonsSlotRange(lessons);
      return {
        firstRow: layout.gridRowOfSlot(firstSlot),
        lastRow: layout.gridRowOfSlot(lastSlot),
      };
    }),
    ...freeBlocksOf(day, week),
  ];
  return nowMarkerOf(
    dayRowsOf(week).get(day)?.timeline ?? [],
    cells,
    minutesToday.value,
  );
});

const markerOf = (day: number, week: number) =>
  pageOfDay(day, week) === todayPage.value ? todayMarker.value : null;

const isNowIn = (span: RowSpan, marker: NowMarker | null) =>
  marker?.firstRow === span.firstRow && marker.lastRow === span.lastRow;

/** The lessons now is in, if it is in any. */
const lessonsNow = (day: number, week: number) => {
  const marker = markerOf(day, week);
  const { gridRowOfSlot } = dayLayoutOf(day, week);
  return lessonGroupsOf(day, week).find(({ lessons }) => {
    const { firstSlot, lastSlot } = lessonsSlotRange(lessons);
    return isNowIn(
      {
        firstRow: gridRowOfSlot(firstSlot),
        lastRow: gridRowOfSlot(lastSlot),
      },
      marker,
    );
  })?.lessons;
};

const freeTimeNow = (day: number, week: number) =>
  freeBlocksOf(day, week).find((block) => isNowIn(block, markerOf(day, week)));

/** Counts down once it has begun, unless set to keep telling when it ends. */
const freeTimeText = (
  until: number,
  {
    isNow,
    isBeforeSchool = false,
  }: { isNow: boolean; isBeforeSchool?: boolean },
) => {
  if (isNow && settings.value.nowMarkerTime === 'remaining') {
    const minutes = until - minutesToday.value;
    return isBeforeSchool
      ? t('schedule.day_starts_in', { minutes })
      : t('schedule.free_left', { minutes });
  }
  const time = formatTimeOfDay(until);
  return isBeforeSchool
    ? t('schedule.day_starts_at', { time })
    : t('schedule.free_until', { time });
};

/** A lesson counts down for itself once now is in it and nothing beside it. */
const lessonFreeTimeIn =
  (week: number) =>
  (lesson: Lesson): LessonFreeTime | undefined => {
    const freeTime = scheduleOfWeek(week).freeTimeAfterLesson(lesson);
    if (!freeTime) return undefined;
    const { until, isBeforeSchool } = freeTime;
    const current = lessonsNow(lesson.day, week);
    const isNow = current?.length === 1 && current[0]?.id === lesson.id;
    return { text: freeTimeText(until, { isNow, isBeforeSchool }), isNow };
  };

/** A break between a lesson's periods, which its teacher places as they like. */
const lessonBreakIn = (week: number) => (lesson: Lesson) => {
  const minutes = breakMinutesBetween(
    timesOf(lesson.day, week),
    lesson.day,
    lessonsSlotRange([lesson]),
  );
  return minutes > 0 && !lesson.cancelled
    ? t('schedule.break', { minutes })
    : undefined;
};

/**
 * Where now is drawn. Parallel courses all take place at once, so they are
 * outlined together instead of a line running through one of them.
 */
const drawnMarkerOf = (day: number, week: number) => {
  const current = lessonsNow(day, week);
  if (current && current.length > 1) return { marker: null };
  const free = freeTimeNow(day, week);
  return {
    marker: markerOf(day, week),
    hasLine: !!current || !!free,
    label: free && freeTimeText(free.time.end, { isNow: true }),
  };
};

const deadlineCountdownText = (minutesLeft: number) => {
  const countdown = formatDeadlineCountdown(minutesLeft);
  return countdown.unit === 'hours'
    ? t('schedule.deadline_left_hours', { hours: countdown.value })
    : t('schedule.deadline_left_minutes', { minutes: countdown.value });
};

const compactCountdownText = (minutesLeft: number) => {
  const countdown = formatDeadlineCountdown(minutesLeft);
  return countdown.unit === 'hours'
    ? t('schedule.hours', { hours: countdown.value })
    : t('schedule.minutes', { minutes: countdown.value });
};

/** Free time holding now counts down on its own, as a break's divider does. */
const nowLabelOf = (day: number, week: number): ScheduleNowLabel | null => {
  const marker = markerOf(day, week);
  if (!marker) return null;
  // When now rests on a passed deadline while another open deadline lies ahead,
  // the passed deadline keeps its name and its time pill counts down.
  if (marker.labelRow === null && marker.firstRow === marker.lastRow) {
    const activeRow = dayLayoutOf(day, week).rows.find(
      (row) => row.gridRow === marker.firstRow,
    );
    if (activeRow?.kind === 'deadline') {
      const weekSchedule = scheduleOfWeek(week);
      const openMinutes = minutesUntilNextOpenDeadline(
        weekSchedule.deadlinesByDay.get(day) ?? [],
        weekSchedule.dayEndMinutesByDay.get(day) ?? null,
        minutesToday.value,
      );
      if (openMinutes !== null) {
        return {
          gridRow: marker.firstRow,
          text: compactCountdownText(openMinutes),
        };
      }
    }
    return null;
  }
  if (
    marker.labelRow === null ||
    marker.minutesLeft === null ||
    freeTimeNow(day, week) ||
    lessonsNow(day, week)?.some(
      (lesson) => lessonFreeTimeIn(week)(lesson)?.isNow,
    )
  ) {
    return null;
  }
  return {
    gridRow: marker.labelRow,
    text:
      settings.value.nowMarkerTime === 'remaining'
        ? t('schedule.minutes', { minutes: marker.minutesLeft })
        : null,
    toggleable: true,
  };
};

/**
 * A divider now rests on stands out; a break's tells how long it has left,
 * unless set to keep its duration. Once end of day is reached, it counts down
 * to the next open deadline below it.
 */
const shownDivider = (
  { kind, deadline, ...divider }: Omit<Divider, 'key'>,
  marker: NowMarker | null,
  day: number,
  week: number,
) => {
  const isNow =
    marker?.firstRow === divider.gridRow && marker.lastRow === divider.gridRow;
  const date = isoDate(dateOf(day, week));

  if (kind === 'deadline' && deadline) {
    return {
      ...divider,
      isNow,
      tone: deadlineTone(deadline, date, todayDate.value, minutesToday.value),
    };
  }

  if (kind === 'dayEnd') {
    const weekSchedule = scheduleOfWeek(week);
    const openMinutes =
      date === todayDate.value
        ? minutesUntilNextOpenDeadline(
            weekSchedule.deadlinesByDay.get(day) ?? [],
            weekSchedule.dayEndMinutesByDay.get(day) ?? null,
            minutesToday.value,
          )
        : null;
    const showCountdown = openMinutes !== null && (!marker || isNow);
    return {
      ...divider,
      label: showCountdown ? deadlineCountdownText(openMinutes) : divider.label,
      isNow,
    };
  }

  if (!isNow) return divider;
  const minutes = marker.minutesLeft;
  const showsDuration =
    minutes === null || settings.value.nowMarkerTime === 'duration';
  return {
    ...divider,
    label: showsDuration
      ? divider.label
      : t('schedule.break_left', { minutes }),
    isNow: true,
    toggleable: minutes !== null,
  };
};

/** Free time says how long it lasts; once now is in it, the now marker does. */
const shownFreeBlocks = (day: number, week: number) =>
  freeBlocksOf(day, week)
    .filter((block) => !isNowIn(block, markerOf(day, week)))
    .map(({ time, includesBreaks, ...block }) => ({
      ...block,
      detail: t(
        includesBreaks ? 'schedule.free_with_breaks' : 'schedule.minutes',
        { minutes: time.end - time.start },
      ),
    }));

/** A lesson opens on the date it takes place in the week it is shown in. */
const lessonRouteIn = (week: number) => (lesson: Lesson) => {
  const date = dateOf(lesson.day, week);
  return scheduleLessonRoute(groupId, isoDate(date), lesson.id);
};

/** The lesson open beside the schedule, on the one date it was opened for. */
const openLessonIdOn = (day: number, week: number) =>
  isoDate(dateOf(day, week)) === route.params.date ? lessonId.value : undefined;

/*
 * Whoever may act on a lesson opens its menu by holding it, as a task's menu
 * opens; everyone else keeps the link's own preview.
 */
const {
  hasLessonMenu,
  openLessonMenu,
  closeLessonMenu,
  onLessonMenuAction,
  menuProps: lessonMenuProps,
  canManageScheduleChanges,
  changeProps: lessonChangeProps,
  closeChange,
} = useScheduleLessonMenu(schedule);

/** Where days off are added and holidays turned off, for who may do so. */
const daysOffRoute = computed(() =>
  canManageScheduleChanges.value
    ? groupScheduleSettingsRoute(groupId, 'days-off')
    : undefined,
);

const emptyDay = (day: number, week: number) =>
  split.value &&
  !loadingLessons.value &&
  !lessonsLoadError.value &&
  !holidayOf(day, week) &&
  !lessonGroupsOf(day, week).length &&
  !dividersOf(day, week).length;
const detailKey = computed(() => {
  if (!split.value) return undefined;
  if (lessonId.value) return `${selectedDate.value}/${lessonId.value}`;
  if (emptyDay(selectedDay.value, shownWeek.value) && agendaEmpty.value) {
    return undefined;
  }
  return selectedDate.value;
});

// Notes name the lesson as the weekly schedule holds it, on the day it took place.
const lessonsWithNotes = computed(
  () =>
    new Set(
      notes.value.flatMap(({ lessonId, lessonDate }) =>
        lessonId && lessonDate ? [`${lessonId}@${lessonDate}`] : [],
      ),
    ),
);
const lessonHasNotesIn = (week: number) => (lesson: Lesson) => {
  const date = dateOf(lesson.day, week);
  return lessonsWithNotes.value.has(
    `${lesson._originalId ?? lesson.id}@${isoDate(date)}`,
  );
};

/*
 * Kept alive while a lesson is open, so the page is where it was left on
 * return. Taken before leaving: once the lesson replaced the schedule, the
 * page is too short to still be scrolled that far.
 */
let scrollTop = 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});

onActivated(() => {
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
});

const personalizedNotice = useDismissibleNotice('personalizedSchedule');

const showPersonalizedNotice = computed(
  () =>
    !personalizedNotice.isDismissed.value &&
    !!isPersonalized.value &&
    hiddenLessonCount.value > 0 &&
    !loadingLessons.value,
);

const skeletonRows = computed(() =>
  loadingLessons.value ? lessonRowsOf(shownWeekLayout.value) : [],
);

const isScheduleEmpty = computed(
  () =>
    !loadingLessons.value &&
    !lessonsLoadError.value &&
    scheduleLessons.value.length === 0 &&
    hiddenLessonCount.value === 0,
);
/** A holiday still shows on a schedule that is not set up yet. */
const isEmptyScheduleDay = (day: number, week: number) =>
  isScheduleEmpty.value && !holidayOf(day, week);
</script>

<template>
  <BaseSplitView :detail-key="detailKey" narrow-pane="detail">
    <div class="page-body">
      <!-- The root fills the screen down to its bottom, which a swipe pages from,
         and starts right below the header on phones. Kept as the sole root
         node (no comments beside it) so BasePageStack's transition animates it
         when opening a lesson. -->

      <AppPageActions v-slot="{ size, docked }">
        <BaseIconButton
          v-if="!showsMonths"
          :label="t('schedule.actions.show_months')"
          placement="top"
          variant="glass"
          :size="size"
          :icon="CalendarRange"
          @click="openMonths"
        />
        <BaseIconButton
          v-if="showsMonths && daysOffRoute"
          :label="t('schedule.days_off.title')"
          placement="top"
          variant="glass"
          :size="size"
          :icon="CalendarOff"
          @click="router.push(daysOffRoute)"
        />
        <!-- Beside the tab bar, there is no room for its name. -->
        <BaseTooltip
          v-if="showsMonths"
          :content="t('recap.title')"
          :disabled="!docked"
          placement="top"
        >
          <BaseButton
            variant="glass"
            :size="size"
            :aria-label="docked ? t('recap.title') : undefined"
            :icon="docked ? History : undefined"
            @click="router.push(recapRoute(groupId))"
          >
            <template v-if="!docked" #default>{{ t('recap.title') }}</template>
          </BaseButton>
        </BaseTooltip>
        <BaseButton
          variant="glass"
          :size="size"
          :data-compact-symbol="todaySymbol"
          @click="showToday"
        >
          {{ t('schedule.actions.today') }}
        </BaseButton>
      </AppPageActions>

      <!-- Out of sight, the months keep their layout where the browser can,
           so they are back the moment they are asked for. -->
      <ScheduleMonthView
        ref="monthView"
        :class="{
          'hidden supports-[content-visibility:hidden]:block supports-[content-visibility:hidden]:[content-visibility:hidden]':
            !showsMonths && !isZooming,
        }"
        :months="monthRange.months.value"
        :days="everySchoolDay"
        :today="todayDate"
        :selected-date="split ? selectedDate : undefined"
        :weekday-label="formatDayInitials"
        :schedule="
          loadingLessons || lessonsLoadError ? undefined : memberSchedule
        "
        :open-tasks-on="openTasksOn"
        :stage="zoom.stage.value"
        @select="openMonthDay"
      />

      <!-- While the views zoom, the day lies beneath the months, its docked
         heading included. A row of the months stands in for its picker, whose
         circle would show through below the row otherwise. Fading, the day no
         longer has the page behind it, so it brings the page's color along,
         out to the screen's edges, or the heading's blur would turn black. -->
      <div
        v-show="!showsMonths || isZooming"
        ref="dayView"
        class="flex flex-1 flex-col"
        :class="{
          'isolate bg-canvas ring-16 ring-canvas **:data-day-picker:invisible':
            isZooming,
        }"
      >
        <CoursePersonalizedViewNotice
          :show="showPersonalizedNotice"
          class="mt-3 mb-4"
          @dismiss="personalizedNotice.dismiss"
        />

        <ScheduleWeekNav
          v-if="split && inputMode === 'mouse'"
          class="mb-2"
          :label="formatWeekMonth(shownWeek)"
          @shift="shiftWeek"
          @months="openMonths"
        />

        <BaseLoadError
          v-if="lessonsLoadError"
          class="mb-2"
          @retry="schedule.retrySchedule"
        >
          {{ t('schedule.errors.load') }}
        </BaseLoadError>
        <BaseLoadError
          v-if="substitutionsFailedFor(shownWeek)"
          class="mb-2"
          @retry="retrySubstitutions"
        >
          {{ t('schedule.errors.load_changes') }}
        </BaseLoadError>

        <BaseLoadError
          v-if="holidaysFailedFor(shownWeek)"
          class="mb-2"
          @retry="retryHolidays"
        >
          {{ t('schedule.errors.load_holidays') }}
        </BaseLoadError>

        <!-- The days reach through this page's padding and the tab bar's room. -->
        <ScheduleGrid
          class="grow"
          bottom-bleed-class="-mb-[calc(--spacing(4)+var(--tab-bar-height))] pb-[calc(--spacing(4)+var(--tab-bar-height))]"
          :empty="isEmptyScheduleDay"
          single-day
          sticky-header
          :pager="dayPager"
          :school-days-of="schoolDaysOf"
          :layout="shownWeekLayout"
          :day-layout="dayLayoutOf"
          :labelled-rows="labelledRowsOf"
          :hides-times="
            (day, week) => !!holidayOf(day, week) || emptyDay(day, week)
          "
          :now-label="nowLabelOf"
          :tab-label="formatDayDate"
          :tab-caption="formatDayInitials"
          :day-heading="formatDayHeading"
          :day-subheading="daySublinesOf"
          :current-page="todayPage"
          @toggle-now-time="toggleNowMarkerTime"
        >
          <template #empty>
            <ScheduleEmptyState />
          </template>

          <template #day-link="{ day, week }">
            <BaseLink
              v-if="hasRecap(day, week)"
              :to="recapRoute(groupId, [isoDate(dateOf(day, week))])"
            >
              {{ t('recap.title') }}
            </BaseLink>
          </template>

          <template #default="{ day, week, column, layout }">
            <ScheduleBreakDivider
              v-for="{ key, ...divider } in dividersOf(day, week)"
              :key="key"
              v-bind="shownDivider(divider, markerOf(day, week), day, week)"
              @toggle="toggleNowMarkerTime"
            />

            <ScheduleFreeBlock
              v-for="{ key, ...block } in shownFreeBlocks(day, week)"
              :key="key"
              v-bind="block"
            />

            <ScheduleHolidayBlock
              v-for="label in holidayLabelsOf(day, week)"
              :key="label.name"
              grid-column="1 / -1"
              v-bind="label"
              :manage-route="daysOffRoute"
            />

            <BaseEmptyState
              v-if="emptyDay(day, week)"
              class="col-span-full row-start-2"
            >
              {{ t('schedule.day.no_lessons') }}
            </BaseEmptyState>
            <ScheduleNowMarker
              v-bind="drawnMarkerOf(day, week)"
              @toggle-time="toggleNowMarkerTime"
            />

            <ScheduleCellSkeleton
              v-for="row in skeletonRows"
              :key="`skel-${column}-${row.slot}`"
              :grid-column="column"
              :grid-row="row.gridRow"
              :slot-number="row.slot"
            />

            <ScheduleLessonGroup
              v-for="{ key, lessons } in lessonGroupsOf(day, week)"
              :key="key"
              :group="lessons"
              :get-display-name="getDisplayName"
              :lesson-route="lessonRouteIn(week)"
              :open-lesson-id="openLessonIdOn(day, week)"
              :is-now="lessons.length > 1 && lessonsNow(day, week) === lessons"
              :lesson-has-notes="lessonHasNotesIn(week)"
              :lesson-free-time="lessonFreeTimeIn(week)"
              :lesson-break="lessonBreakIn(week)"
              :has-context-menu="hasLessonMenu"
              :time="layout.differingTimeOf(lessons)"
              :style="layout.groupStyle(lessons, column)"
              @contextmenu-lesson="
                (lesson, event) => openLessonMenu(lesson, week, event)
              "
            />
          </template>
        </ScheduleGrid>
      </div>

      <ScheduleLessonMenu
        v-bind="lessonMenuProps"
        @action="onLessonMenuAction"
        @close="closeLessonMenu"
      />

      <ScheduleChangeModal
        v-if="canManageScheduleChanges"
        v-bind="lessonChangeProps"
        @close="closeChange"
        @saved="closeChange"
      />
    </div>
    <template #detail>
      <ScheduleLessonPage v-if="lessonId" embedded />
      <ScheduleDayAgenda
        v-else
        :heading="formatDayHeading(selectedDay, shownWeek)"
        :tasks="dayTasks"
        :notes="dayNotes"
        :loading="agendaLoading"
        :task-error="taskError"
        :note-error="noteError"
        @retry-tasks="retryTasks"
        @retry-notes="retryNotes"
      />
    </template>
  </BaseSplitView>
</template>
