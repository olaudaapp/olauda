<script setup lang="ts">
import { computed, ref, watch, onActivated, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { CalendarRange, CalendarSync } from '@lucide/vue';
import {
  onBeforeRouteLeave,
  useRoute,
  useRouter,
  type RouteLocationRaw,
} from 'vue-router';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useScheduleLessonChange } from '@/modules/schedule/composables/useScheduleLessonChange';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useScheduleMonthRange } from '@/modules/schedule/composables/useScheduleMonthRange';
import { useScheduleMonthZoom } from '@/modules/schedule/composables/useScheduleMonthZoom';
import { useWeekCache } from '@/modules/schedule/composables/useWeekCache';
import { useOpenTaskCounts } from '@/modules/tasks/composables/useOpenTaskCounts';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import type {
  Holiday,
  Lesson,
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
import {
  useHolidayLabel,
  type HolidayLabel,
} from '@/modules/schedule/composables/useHolidayLabel';
import { holidayRuns } from '@/modules/schedule/utils/holidays';
import { isoDate, parseIsoDate } from '@/modules/schedule/utils/weekday';
import { pageOf, weekOfPage } from '@/modules/schedule/utils/schedulePages';
import {
  monthIndexOf,
  monthRowOf,
  type MonthRow,
} from '@/modules/schedule/utils/monthWeeks';

import CoursePersonalizedViewNotice from '@/modules/courses/components/CoursePersonalizedViewNotice.vue';
import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleBreakDivider from '@/modules/schedule/components/ScheduleBreakDivider.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';
import ScheduleCellSkeleton from '@/modules/schedule/components/ScheduleCellSkeleton.vue';
import ScheduleNowMarker from '@/modules/schedule/components/ScheduleNowMarker.vue';
import ScheduleFreeBlock from '@/modules/schedule/components/ScheduleFreeBlock.vue';
import ScheduleHolidayBlock from '@/modules/schedule/components/ScheduleHolidayBlock.vue';
import ScheduleWeekNav from '@/modules/schedule/components/ScheduleWeekNav.vue';
import ScheduleMonthView from '@/modules/schedule/components/ScheduleMonthView.vue';
import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';
import ScheduleCalendarModal from '@/modules/schedule/components/ScheduleCalendarModal.vue';
import AppPageActions from '@/shell/components/AppPageActions.vue';

// Pages run on past Friday into the following weeks, and back before Monday.
const dayPager = useSchedulePager();
const { hasPaged, selectedPage, goToPage, showPage, skipToPage } = dayPager;

const shownWeek = computed(() => weekOfPage(selectedPage.value));

const schedule = useSchedule(shownWeek, { includeDeadlines: true });
const {
  isPersonalized,
  hiddenLessonCount,
  loadingLessons,
  days,
  scheduleConfig,
  scheduleOfWeek,
  now,
  minutesToday,
  todayWeek,
  todayPage,
  activeOrNextGroupKey,
  getDisplayName,
  defaultPage,
  dateOfPage,
  pageOfDate,
  weekKeyOf,
  formatDayDate,
  formatDayHeading,
  formatWeekMonth,
  formatDayInitials,
  substitutionsFailedFor,
  retrySubstitutions,
  holidayOf,
  holidaysFailedFor,
  retryHolidays,
  substitutionsLoadedFor,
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

const isPhone = useIsPhoneViewport();

const showCalendarModal = ref(false);

const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();

/*
 * Above a phone's days lie the months, one page running on through the
 * years, which zoom into the day picked and back out of the day shown.
 */
const dayView = useTemplateRef('dayView');
const monthViewInstance = useTemplateRef('monthView');
const monthView = computed(() => {
  const el: unknown = monthViewInstance.value?.$el;
  return el instanceof HTMLElement ? el : null;
});
const zoom = useScheduleMonthZoom(dayView, monthView);
const showsMonths = computed(
  () => isPhone.value && zoom.view.value === 'month',
);
const isZooming = computed(() => zoom.stage.value !== null);
const monthRange = useScheduleMonthRange(
  monthView,
  computed(() => showsMonths.value && !isZooming.value),
);
/** Rendered once first opened, then kept for the way back. */
const hasMonthView = ref(false);
const todayDate = computed(() => isoDate(now.value));

async function openMonths() {
  if (isZooming.value) return;
  const date = dateOfPage(selectedPage.value);
  hasMonthView.value = true;
  await monthRange.include(monthIndexOf(date));
  void zoom.openMonths(monthRowOf(date), isoDate(date));
}

function openMonthDay(date: string, row: MonthRow) {
  if (isZooming.value) return;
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

const { openTasksOn } = useOpenTaskCounts(groupId, isPersonalized);

/**
 * Blank until the tasks have loaded, rather than claiming there are none;
 * then the exams if any, and the open assignments, even none.
 */
const openTasksOf = (day: number, week: number) => {
  const date = isoDate(dateOfPage(pageOf(week, days.indexOf(day))));
  const counts = openTasksOn(date);
  if (!counts) return [];
  const assignments = t('tasks.open_count', counts.assignments);
  return counts.exams > 0
    ? [t('tasks.exam_count', counts.exams), assignments]
    : [assignments];
};

const pageOfQueryDate = (date: unknown) => {
  if (typeof date !== 'string') return null;
  const parsed = parseIsoDate(date);
  return isoDate(parsed) === date ? pageOfDate(parsed) : null;
};

/** A linked date counts as paged to, so the loaded lessons never move off it. */
const linkedPage = pageOfQueryDate(route.query.date);

if (linkedPage === null) showPage(defaultPage.value);
else skipToPage(linkedPage);

/*
 * The URL names a date only away from what the schedule opens on: a phone
 * pages through days, a wider screen through weeks, named by their Monday.
 * The months run on as one page, which names none.
 */
const queryDate = computed(() => {
  if (showsMonths.value) return undefined;
  if (isPhone.value) {
    return selectedPage.value === defaultPage.value
      ? undefined
      : isoDate(dateOfPage(selectedPage.value));
  }
  const defaultWeek = weekOfPage(defaultPage.value);
  return shownWeek.value === defaultWeek
    ? undefined
    : weekKeyOf(shownWeek.value);
});

// After the loaded lessons have moved the first page to its school day.
watch(
  queryDate,
  (date) => {
    // Kept alive behind an opened lesson, whose URL is not the schedule's.
    if (route.name !== 'group-schedule' || route.query.date === date) return;
    void router.replace({ query: { ...route.query, date } });
  },
  { immediate: true, flush: 'post' },
);

watch(loadingLessons, (loading) => {
  if (!loading && !hasPaged.value) showPage(defaultPage.value);
});

/** The days stay selected as the weeks change. */
const shiftWeek = (weeks: -1 | 1) =>
  skipToPage(selectedPage.value + weeks * days.length);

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
  /** The rows a phone labels, once the lessons are known. */
  labelledRows?: ReadonlySet<number>;
  /** The labelled rows up to the day's end, which now passes in order. */
  timeline: ScheduleRow[];
}

/*
 * A day's breaks stop at the last lesson the member attends, where the
 * closing divider takes the place of the row that follows it. A phone labels
 * only the rows its day fills: slots up to the last lesson shown and the rows
 * holding a divider.
 *
 * Filtered to the member's courses, the slots up to then without a lesson
 * read as free time; a break between two of them belongs to it and gets no
 * row on its day. Counting its breaks, free time also takes in the ones
 * right before and after it: the one before keeps its row, whose time is
 * where the free time starts, but no divider.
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
    if (row.kind === 'lesson' && row.slot <= lastShownSlot) {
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
    const time = freeTimeMinutes(
      scheduleConfig.value,
      day,
      firstSlot,
      lastSlot,
    );
    const lessonsMinutes =
      (lastSlot - firstSlot + 1) * scheduleConfig.value.lessonDurationMins;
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

const weekRowsOf = useWeekCache(
  (week) =>
    new Map(
      days.map((day, dayIndex) => [
        day,
        rowsOfDay(scheduleOfWeek(week).weekLayout, day, week, dayIndex + 2),
      ]),
    ),
);

const phoneRowsOf = useWeekCache(
  (week) =>
    new Map(
      days.map((day) => [day, rowsOfDay(dayLayoutOf(day, week), day, week, 2)]),
    ),
);

const dividersOf = (day: number, week: number) =>
  (isPhone.value ? phoneRowsOf : weekRowsOf)(week).get(day)?.dividers ?? [];

const labelledRowsOf = (day: number, week: number) =>
  phoneRowsOf(week).get(day)?.labelledRows;

const lessonGroupsOfWeek = useWeekCache<ReadonlyMap<number, LessonGroup[]>>(
  (week) =>
    loadingLessons.value
      ? new Map()
      : lessonGroupsByDay(scheduleOfWeek(week).groupedLessons),
);

interface HolidayCell extends HolidayLabel {
  key: string;
  gridColumn: string;
}

const { holidayLabel } = useHolidayLabel(now, days);

const holidayCell = (
  holiday: Holiday,
  key: string,
  gridColumn: string,
): HolidayCell => ({
  key,
  gridColumn,
  ...holidayLabel(holiday),
});

const weekHolidayRunsOf = useWeekCache((week) =>
  holidayRuns(days, (day) => holidayOf(day, week)),
);

/**
 * A phone gives a holiday the whole day, its times included. Side by side,
 * days next to each other on the same holiday share one cell, placed by the
 * first of them.
 */
const holidayCellsOf = (
  day: number,
  week: number,
  column: number,
): HolidayCell[] => {
  if (isPhone.value) {
    const holiday = holidayOf(day, week);
    return holiday ? [holidayCell(holiday, `holiday-${day}`, '1 / -1')] : [];
  }
  return weekHolidayRunsOf(week)
    .filter((run) => run.firstDay === day)
    .map((run) =>
      holidayCell(
        run.holiday,
        `holiday-${day}`,
        `${column} / span ${run.dayCount}`,
      ),
    );
};

const isHoliday = (day: number, week: number) => !!holidayOf(day, week);

const freeBlocksOf = (day: number, week: number) =>
  (isPhone.value ? phoneRowsOf : weekRowsOf)(week).get(day)?.freeBlocks ?? [];

const lessonGroupsOf = (day: number, week: number) =>
  lessonGroupsOfWeek(week).get(day) ?? [];

/** Where now falls on today's page, which only a phone marks. */
const todayMarker = computed(() => {
  const page = todayPage.value;
  if (!isPhone.value || page === null) {
    return null;
  }
  const week = todayWeek.value;
  const day = days[page - pageOf(week, 0)];
  if (day === undefined) return null;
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
    phoneRowsOf(week).get(day)?.timeline ?? [],
    cells,
    minutesToday.value,
  );
});

const markerOf = (day: number, week: number) =>
  pageOf(week, days.indexOf(day)) === todayPage.value
    ? todayMarker.value
    : null;

const isNowIn = (span: RowSpan, marker: NowMarker | null) =>
  marker?.firstRow === span.firstRow && marker.lastRow === span.lastRow;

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

/** Like a break's divider, free time holding now counts down on its own. */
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
    freeBlocksOf(day, week).some((block) => isNowIn(block, marker))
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
  const date = isoDate(dateOfPage(pageOf(week, days.indexOf(day))));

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

/**
 * Free time says how long it lasts, or once now is in it, how long it has
 * left, unless set to keep its duration.
 */
const shownFreeBlock = (
  { time, includesBreaks, ...block }: Omit<FreeBlock, 'key'>,
  marker: NowMarker | null,
) => {
  const isNow = isNowIn(block, marker);
  if (isNow && settings.value.nowMarkerTime === 'remaining') {
    return {
      ...block,
      detail: t('schedule.free_left', {
        minutes: time.end - minutesToday.value,
      }),
      isNow,
    };
  }
  return {
    ...block,
    detail: t(
      includesBreaks ? 'schedule.free_with_breaks' : 'schedule.minutes',
      { minutes: time.end - time.start },
    ),
    isNow,
  };
};

const isActiveGroup = (key: string, week: number) =>
  week === todayWeek.value && key === activeOrNextGroupKey.value;

/** A lesson opens on the date it takes place in the week it is shown in. */
const lessonRouteIn = (week: number) => (lesson: Lesson) => {
  const date = dateOfPage(pageOf(week, days.indexOf(lesson.day)));
  return scheduleLessonRoute(groupId, isoDate(date), lesson.id);
};

/*
 * Whoever may change lessons changes one by holding it, as a task's menu
 * opens; everyone else keeps the link's own preview.
 */
const { checkPermission } = useGroups();
const canManageScheduleChanges = computed(() =>
  checkPermission('manage_schedule_changes'),
);

const changing = ref<{ lesson: Lesson; week: number } | null>(null);
const {
  weekStart: changingWeekStart,
  scheduledLesson: changingLesson,
  scheduledDayHeading: changingDayHeading,
  existingChange: changingExistingChange,
} = useScheduleLessonChange(
  schedule,
  () => changing.value?.lesson ?? null,
  () => changing.value?.week ?? shownWeek.value,
);

/** As on the lesson's page, only once the week's changes are known. */
function changeLesson(lesson: Lesson, week: number) {
  if (!substitutionsLoadedFor(week)) return;
  changing.value = { lesson, week };
}

// Notes name the lesson as the weekly schedule holds it, on the day it took
// place.
const { notes } = useNoteLibrary(groupId);
const lessonsWithNotes = computed(
  () =>
    new Set(
      notes.value.flatMap(({ lessonId, lessonDate }) =>
        lessonId && lessonDate ? [`${lessonId}@${lessonDate}`] : [],
      ),
    ),
);
const lessonHasNotesIn = (week: number) => (lesson: Lesson) => {
  const date = dateOfPage(pageOf(week, days.indexOf(lesson.day)));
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
</script>

<template>
  <div class="flex flex-1 flex-col p-4" :class="{ 'pt-0': isPhone }">
    <!-- The root fills the screen down to its bottom, which a swipe pages from,
         and starts right below the header on phones. Kept as the sole root
         node (no comments beside it) so BasePageStack's transition animates it
         when opening a lesson. -->
    <!-- Wider screens page by weeks, with their own way back in the week nav. -->
    <AppPageActions v-slot="{ size }">
      <BaseTooltip :content="t('schedule.calendar_feed.title')" placement="top">
        <BaseButton
          variant="glass"
          :size="size"
          :aria-label="t('schedule.calendar_feed.title')"
          :icon="CalendarSync"
          @click="showCalendarModal = true"
        />
      </BaseTooltip>
      <BaseTooltip
        v-if="isPhone && !showsMonths"
        :content="t('schedule.actions.show_months')"
        placement="top"
      >
        <BaseButton
          variant="glass"
          :size="size"
          :aria-label="t('schedule.actions.show_months')"
          :icon="CalendarRange"
          @click="openMonths"
        />
      </BaseTooltip>
      <BaseButton
        v-if="isPhone"
        variant="glass"
        :size="size"
        @click="showToday"
      >
        {{ t('schedule.actions.today') }}
      </BaseButton>
    </AppPageActions>

    <ScheduleMonthView
      v-if="isPhone && hasMonthView"
      v-show="showsMonths || isZooming"
      ref="monthView"
      :months="monthRange.months.value"
      :days="days"
      :today="todayDate"
      :weekday-label="formatDayInitials"
      :open-tasks-on="openTasksOn"
      :stage="zoom.stage.value"
      @select="openMonthDay"
    />

    <!-- While the views zoom, the day lies beneath the months, its own
         docked picker and heading included. -->
    <div
      v-show="!showsMonths || isZooming"
      ref="dayView"
      class="flex flex-1 flex-col"
      :class="{ isolate: isZooming }"
    >
      <CoursePersonalizedViewNotice
        :show="showPersonalizedNotice"
        class="mb-4"
        @dismiss="personalizedNotice.dismiss"
      />

      <ScheduleWeekNav
        v-if="!isPhone"
        class="mb-2"
        :label="formatWeekMonth(shownWeek)"
        @shift="shiftWeek"
        @today="skipToPage(defaultPage)"
      />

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
        sticky-header
        :pager="dayPager"
        :layout="shownWeekLayout"
        :week-layout="(week) => scheduleOfWeek(week).weekLayout"
        :day-layout="dayLayoutOf"
        :labelled-rows="labelledRowsOf"
        :hides-times="isHoliday"
        :now-label="nowLabelOf"
        :tab-label="formatDayDate"
        :tab-caption="formatDayInitials"
        :day-heading="formatDayHeading"
        :day-subheading="openTasksOf"
        :column-date="formatDayDate"
        :current-page="todayPage"
        @toggle-now-time="toggleNowMarkerTime"
      >
        <template #default="{ day, week, column, layout }">
          <ScheduleBreakDivider
            v-for="{ key, ...divider } in dividersOf(day, week)"
            :key="key"
            v-bind="shownDivider(divider, markerOf(day, week), day, week)"
            @toggle="toggleNowMarkerTime"
          />

          <ScheduleFreeBlock
            v-for="{ key, ...block } in freeBlocksOf(day, week)"
            :key="key"
            v-bind="shownFreeBlock(block, markerOf(day, week))"
            @toggle-time="toggleNowMarkerTime"
          />

          <ScheduleHolidayBlock
            v-for="{ key, ...cell } in holidayCellsOf(day, week, column)"
            :key="key"
            v-bind="cell"
          />

          <ScheduleNowMarker :marker="markerOf(day, week)" />

          <ScheduleCellSkeleton
            v-for="row in skeletonRows"
            :key="`skel-${column}-${row.slot}`"
            :grid-column="column"
            :grid-row="row.gridRow"
            :slot-number="row.slot"
            :radius="isPhone ? 'lg' : 'md'"
          />

          <ScheduleLessonGroup
            v-for="{ key, lessons } in lessonGroupsOf(day, week)"
            :key="key"
            :group="lessons"
            :is-active="isActiveGroup(key, week)"
            :get-display-name="getDisplayName"
            :lesson-route="lessonRouteIn(week)"
            :lesson-has-notes="lessonHasNotesIn(week)"
            :has-context-menu="canManageScheduleChanges"
            :time="layout.differingTimeOf(lessons)"
            :style="layout.groupStyle(lessons, column)"
            @contextmenu-lesson="(lesson) => changeLesson(lesson, week)"
          />
        </template>
      </ScheduleGrid>
    </div>

    <ScheduleChangeModal
      v-if="canManageScheduleChanges"
      :lesson="changingLesson"
      :change="changingExistingChange"
      :week-start="changingWeekStart"
      :day-label="changingDayHeading"
      @close="changing = null"
      @saved="changing = null"
    />

    <ScheduleCalendarModal
      :open="showCalendarModal"
      :group-id="groupId"
      @cancel="showCalendarModal = false"
    />
  </div>
</template>
