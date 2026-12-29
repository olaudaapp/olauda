import {
  ref,
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  type Ref,
} from 'vue';
import { useEventListener, useMounted } from '@vueuse/core';
import { useQueries, useQuery } from '@tanstack/vue-query';
import { useI18n } from 'vue-i18n';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type {
  Holiday,
  Lesson,
  MemberSchedule,
  Schedule,
  ScheduleConfig,
  Substitution,
} from '@/modules/schedule/types';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
  lessonLastSlot,
  lessonsSlotRange,
} from '@/modules/schedule/utils/lesson';
import {
  lessonMinutes,
  slotRangeMinutes,
} from '@/modules/schedule/utils/slotTimes';
import {
  buildScheduleLayout,
  freeSlotRuns,
  slotsBeforeTakenInBreaks,
  slotsJoinedToNext,
} from '@/modules/schedule/utils/layout';
import {
  isoDate,
  mondayOf,
  WEEKDAYS,
  weekdayOf,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';
import {
  dateOfDay,
  dateOfPage as dateOfPageFrom,
  pageBeside,
  pageOf,
  pageOfDate as pageOfDateFrom,
  schoolPageFrom,
  weekOfPage,
  weekStartOf as weekStartFrom,
} from '@/modules/schedule/utils/schedulePages';
import {
  holidaysQuery,
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import {
  holidayOn,
  isFirstSchoolDaySince,
} from '@/modules/schedule/utils/holidays';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import {
  abWeekOfWeek,
  everySchoolDay,
  hasSchoolOn as hasSchoolOnIn,
  isInEffect,
  isShortDay,
  schoolDaysOfWeek,
  timesOn,
  timetableOn,
} from '@/modules/schedule/utils/timetables';
import { personalLessons } from '@/modules/schedule/utils/personalLessons';
import {
  daySlots,
  freeTimeAfter,
  isAttended,
  type DayCells,
} from '@/modules/schedule/utils/cancelledLessons';
import type { ScheduleDeadline } from '@/modules/schedule/utils/deadlines';
import { useScheduleDeadlines } from './useScheduleDeadlines';
import { useScheduleDisplay } from './useScheduleDisplay';
import { useWeekCache } from './useWeekCache';

const MS_PER_MINUTE = 60 * 1000;
const NO_SUBSTITUTIONS: readonly Substitution[] = [];

/**
 * The group's schedule with the changes of each week applied. The weeks of
 * today and the next school day are always loaded; `shownWeek` adds the week
 * on screen and its neighbours, so a swipe finds them ready, and `otherWeeks`
 * any more.
 */
export function useSchedule(
  shownWeek?: Ref<number>,
  {
    includeDeadlines = false,
    isWhole,
    otherWeeks,
  }: {
    includeDeadlines?: boolean;
    /** Every lesson of the group's, whoever takes it. */
    isWhole?: Ref<boolean>;
    otherWeeks?: Readonly<Ref<readonly number[]>>;
  } = {},
) {
  const { locale, t } = useI18n();
  const userStore = useUserStore();
  const {
    days,
    placeholderSchedule,
    schedulesCoursesIndividually,
    formatDayName,
    formatDayInitials,
    getDisplayName,
  } = useScheduleDisplay();
  const groupId = useGroupPageId();
  const { findGroup } = useGroups();

  const hasCourseSelection = computed(
    () => findGroup(groupId)?.courseSetup === 'done',
  );
  const isPersonalized = computed(
    () => !!findGroup(groupId)?.personalized && hasCourseSelection.value,
  );
  const { deadlinesAfter } = useScheduleDeadlines(
    groupId,
    isPersonalized,
    includeDeadlines,
  );

  /*
   * A page kept alive behind another one shares that page's queries, so only
   * the one on screen tells about a failed load.
   */
  const isShown = ref(true);
  onActivated(() => (isShown.value = true));
  onDeactivated(() => (isShown.value = false));
  const toastLoadError = (
    load: {
      error: Readonly<Ref<unknown>>;
      isLoadingError: Readonly<Ref<boolean>>;
      isSuccess: Readonly<Ref<boolean>>;
    },
    fallbackKey: string,
  ) =>
    useLoadErrorToast(
      {
        error: load.error,
        isLoadingError: computed(
          () => isShown.value && load.isLoadingError.value,
        ),
        isSuccess: load.isSuccess,
      },
      (error) => apiErrorMessage(error, t(fallbackKey)),
    );

  const scheduleResult = useQuery(
    computed(() => scheduleQuery(groupId, isWhole?.value)),
  );
  // Without its subjects, the schedule still shows its lessons as they are.
  const subjectsResult = useQuery(subjectsQuery(groupId));

  const groupSchedule = computed<MemberSchedule>(
    () => scheduleResult.data.value ?? placeholderSchedule.value,
  );
  const lessons = computed(() => groupSchedule.value.lessons);
  /** A failed reload keeps the schedule that is already shown. */
  const lessonsLoadError = computed(() => scheduleResult.isLoadingError.value);
  toastLoadError(scheduleResult, 'schedule.errors.load');

  function retrySchedule() {
    void scheduleResult.refetch();
    if (subjectsResult.isError.value) void subjectsResult.refetch();
  }

  const now = ref(new Date());
  const minutesToday = computed(
    () => now.value.getHours() * 60 + now.value.getMinutes(),
  );

  const firstMonday = mondayOf(now.value);
  const weekStartOf = (week: number) => weekStartFrom(firstMonday, week);
  const weekKeyOf = (week: number) => isoDate(weekStartOf(week));
  const dateOf = (day: number, week: number) =>
    dateOfDay(firstMonday, week, day);
  const isoDateOf = (day: number, week: number) => isoDate(dateOf(day, week));

  /** Whether it is an A or a B week; null in a group without them. */
  const abWeekOf = (week: number) =>
    abWeekOfWeek(groupSchedule.value, weekKeyOf(week));

  /** The weekdays with school in a week, by the timetable of each day. */
  const schoolDaysOf = useWeekCache((week) =>
    schoolDaysOfWeek(groupSchedule.value, weekKeyOf(week)),
  );

  /** Whether a YYYY-MM-DD date has school on its weekday, holidays aside. */
  const hasSchoolOn = (date: string) =>
    hasSchoolOnIn(groupSchedule.value, date);

  const timesOfWeek = useWeekCache(
    (week): ReadonlyMap<number, ScheduleConfig> =>
      new Map(
        WEEKDAYS.map((day) => [
          day,
          timesOn(groupSchedule.value, isoDateOf(day, week)),
        ]),
      ),
  );
  /** When the periods of a day start and end; each day has its own times. */
  const timesOf = (day: number, week: number) => timesOfWeek(week).get(day)!;

  const isShortDayOf = (day: number, week: number) =>
    isShortDay(groupSchedule.value, isoDateOf(day, week));

  /** A regular lesson as the timetable of its day in the week has it. */
  const scheduledLessonOf = (id: string, week: number) =>
    lessons.value.find(
      (lesson) =>
        lesson.id === id && isInEffect(lesson, isoDateOf(lesson.day, week)),
    ) ?? null;

  const todayWeek = computed(() =>
    weeksBetween(firstMonday, mondayOf(now.value)),
  );

  const dateOfPage = (page: number) => dateOfPageFrom(firstMonday, page);
  /** The page showing a date; a day without school shows the next one with it. */
  const pageOfDate = (date: Date) => {
    const page = pageOfDateFrom(firstMonday, date);
    return schoolPageFrom(page, 1, schoolDaysOf) ?? page;
  };
  const pageOfDay = (day: number, week: number) => pageOf(week, day);

  const firstDayOf = (week: number) =>
    dateOf(schoolDaysOf(week)[0] ?? WEEKDAYS[0]!, week);
  const lastDayOf = (week: number) =>
    dateOf(schoolDaysOf(week).at(-1) ?? WEEKDAYS.at(-1)!, week);

  const formatDayDate = (day: number, week: number): string =>
    new Intl.DateTimeFormat(locale.value, { day: 'numeric' }).format(
      dateOf(day, week),
    );

  const formatDayHeading = (day: number, week: number): string =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dateOf(day, week));

  // A week running into the next month names both, shortened to stay on one line.
  const formatWeekMonth = (week: number): Intl.DateTimeRangeFormatPart[] => {
    const start = firstDayOf(week);
    const end = lastDayOf(week);
    return new Intl.DateTimeFormat(locale.value, {
      month: start.getMonth() === end.getMonth() ? 'long' : 'short',
      year: 'numeric',
    }).formatRangeToParts(start, end);
  };

  /*
   * Each week's changes are a query of their own, so a week swiped to loads
   * only itself and a week swiped back to is still known.
   */
  // The page picks the week it opens on after this runs, during its own setup.
  const isMounted = useMounted();
  const neededWeeks = computed(() => {
    const weeks = [todayWeek.value, todayWeek.value + 1];
    if (shownWeek && isMounted.value) {
      weeks.push(shownWeek.value - 1, shownWeek.value, shownWeek.value + 1);
    }
    weeks.push(...(otherWeeks?.value ?? []));
    return [...new Set(weeks)];
  });
  const neededWeekKeys = computed(() => neededWeeks.value.map(weekKeyOf));

  const substitutionResults = useQueries({
    queries: () =>
      neededWeekKeys.value.map((weekKey) =>
        substitutionsQuery(groupId, { from: weekKey, to: weekKey }),
      ),
  });

  const substitutionResultOf = computed(
    () =>
      new Map(
        neededWeekKeys.value.map((weekKey, index) => [
          weekKey,
          substitutionResults.value[index],
        ]),
      ),
  );

  // Cached per week, so a week only rebuilds once its own changes do.
  const substitutionsOf = useWeekCache(
    (week): readonly Substitution[] =>
      substitutionResultOf.value.get(weekKeyOf(week))?.data ?? NO_SUBSTITUTIONS,
  );

  /** Whether the week's changes loaded, so an empty list really means none. */
  const substitutionsLoadedFor = (week: number) =>
    substitutionResultOf.value.get(weekKeyOf(week))?.data !== undefined;

  /** Whether the week's changes are unknown because loading them failed. */
  const substitutionsFailedFor = (week: number) =>
    !!substitutionResultOf.value.get(weekKeyOf(week))?.isLoadingError;

  const loadingSubs = computed(() =>
    substitutionResults.value.some((result) => result.isPending),
  );

  const failedSubstitutions = computed(() =>
    substitutionResults.value.filter((result) => result.isLoadingError),
  );

  // One toast per outage, not one per week swiped to while it lasts.
  toastLoadError(
    {
      error: computed(() => failedSubstitutions.value[0]?.error),
      isLoadingError: computed(() => failedSubstitutions.value.length > 0),
      isSuccess: computed(() =>
        substitutionResults.value.every((result) => result.isSuccess),
      ),
    },
    'schedule.errors.load_changes',
  );

  /** Asks again for the weeks on screen whose changes failed to load. */
  function retrySubstitutions() {
    failedSubstitutions.value.forEach((result) => void result.refetch());
  }

  /*
   * Days off come per calendar year, for the years the needed weeks touch.
   * Those of today's weeks are part of loading the timetable, so it never
   * shows lessons that a holiday takes away a moment later.
   */
  const yearsOfWeek = (week: number) => [
    firstDayOf(week).getFullYear(),
    lastDayOf(week).getFullYear(),
  ];
  const neededHolidayYears = computed(() => [
    ...new Set(neededWeeks.value.flatMap(yearsOfWeek)),
  ]);

  const holidayResults = useQueries({
    queries: () =>
      neededHolidayYears.value.map((year) => holidaysQuery(groupId, year)),
  });

  const holidayResultOf = computed(
    () =>
      new Map(
        neededHolidayYears.value.map((year, index) => [
          year,
          holidayResults.value[index],
        ]),
      ),
  );

  const knownHolidays = computed(() =>
    holidayResults.value.flatMap((result) => result.data ?? []),
  );

  const holidaysOfWeek = useWeekCache(
    (week): ReadonlyMap<number, Holiday> =>
      new Map(
        schoolDaysOf(week).flatMap((day) => {
          const holiday = holidayOn(
            knownHolidays.value,
            isoDate(dateOf(day, week)),
          );
          return holiday ? [[day, holiday] as const] : [];
        }),
      ),
  );

  /** The holiday a day of the week falls on, which takes all its lessons. */
  const holidayOf = (day: number, week: number) =>
    holidaysOfWeek(week).get(day);

  /** Whether it is the first day with school under its timetable. */
  const isFirstDayOfTimetable = (day: number, week: number) => {
    const date = isoDateOf(day, week);
    const { startsOn, schoolDays } = timetableOn(groupSchedule.value, date);
    return (
      !!startsOn &&
      isFirstSchoolDaySince(startsOn, date, schoolDays, knownHolidays.value)
    );
  };

  /** Whether the week may hide holidays because loading them failed. */
  const holidaysFailedFor = (week: number) =>
    yearsOfWeek(week).some(
      (year) => !!holidayResultOf.value.get(year)?.isLoadingError,
    );

  function retryHolidays() {
    holidayResults.value
      .filter((result) => result.isLoadingError)
      .forEach((result) => void result.refetch());
  }

  const loadingHolidays = computed(() =>
    [todayWeek.value, todayWeek.value + 1]
      .flatMap(yearsOfWeek)
      .some((year) => !!holidayResultOf.value.get(year)?.isPending),
  );

  const loadingLessons = computed(
    () =>
      scheduleResult.isPending.value ||
      subjectsResult.isPending.value ||
      loadingHolidays.value,
  );

  const today = computed(() => isoDate(now.value));
  const personalLessonList = computed(() =>
    personalLessons(lessons.value, subjectsResult.data.value ?? [], {
      courseIds: new Set(
        (userStore.user?.courses ?? []).map(({ courseId }) => courseId),
      ),
      pastCourses: groupSchedule.value.pastCourses,
      hasCourseSelection: hasCourseSelection.value,
      isPersonalized: isPersonalized.value,
      schedulesCoursesIndividually: schedulesCoursesIndividually.value,
      today: today.value,
    }),
  );

  /** The regular schedule as the member sees it, before any week's changes. */
  const memberSchedule = computed<Schedule>(() => ({
    ...groupSchedule.value,
    lessons: personalLessonList.value.lessons,
  }));

  /** Today's lessons the member does not see because of their course selection. */
  const hiddenLessonCount = computed(
    () =>
      groupSchedule.value.hiddenByCourses +
      personalLessonList.value.hiddenCount,
  );

  const lastSlotByDayOf = (dayLessons: Lesson[]) => {
    const byDay = new Map<number, number>();
    dayLessons.forEach((lesson) => {
      byDay.set(
        lesson.day,
        Math.max(byDay.get(lesson.day) ?? 0, lessonLastSlot(lesson)),
      );
    });
    return byDay;
  };

  const scheduleOfWeek = useWeekCache((week) => {
    const schoolDays = schoolDaysOf(week);
    const holidays = holidaysOfWeek(week);
    // A holiday leaves its day as if the timetable had no lessons on it, and
    // a change can have moved a lesson to a day that has no school anymore.
    const effectiveLessons = lessonsOfWeek(
      memberSchedule.value,
      weekKeyOf(week),
      substitutionsOf(week),
    ).filter(
      (lesson) => schoolDays.includes(lesson.day) && !holidays.has(lesson.day),
    );
    const groupedLessons = groupOverlappingLessons(effectiveLessons);
    const groupsOfDay = lessonGroupsByDay(groupedLessons);
    /** The last slot of each day that shows a lesson at all. */
    const lastShownSlotByDay = lastSlotByDayOf(effectiveLessons);
    const attendedLessons = effectiveLessons.filter(isAttended);
    /** The last slot of each day the member actually has to attend. */
    const lastAttendedSlotByDay = lastSlotByDayOf(attendedLessons);
    const daySlotsByDay = new Map(
      [...groupsOfDay].map(([day, groups]) => [day, daySlots(groups)]),
    );

    const freeTimeByLesson = new Map(
      effectiveLessons.map((lesson) => [
        lesson.id,
        freeTimeAfter(
          lesson,
          effectiveLessons.filter(({ day }) => day === lesson.day),
          timesOf(lesson.day, week),
          hasCourseSelection.value,
        ),
      ]),
    );

    const freeRunsByDay = new Map(
      schoolDays.map((day) => {
        const lastAttendedSlot = lastAttendedSlotByDay.get(day);
        const runs =
          isPersonalized.value && lastAttendedSlot !== undefined
            ? freeSlotRuns(
                groupedLessons.filter((group) => group.day === day),
                lastAttendedSlot,
                {},
              )
            : [];
        // Before the first lesson, the cancelled ones already tell how long
        // the member is free.
        const firstSlot = daySlotsByDay.get(day)?.firstSlot ?? 1;
        return [day, runs.filter((run) => run.firstSlot >= firstSlot)];
      }),
    );
    const freeRunsOfDay = (day: number) => freeRunsByDay.get(day) ?? [];

    const lessonCellsOfDay = (day: number) =>
      (groupsOfDay.get(day) ?? []).map(({ lessons }) =>
        lessonsSlotRange(lessons),
      );
    /** The cells of a day: its lessons, and filtered, the free time between them. */
    const cellsOfDay = (day: number) => [
      ...lessonCellsOfDay(day),
      ...freeRunsOfDay(day),
    ];

    /*
     * Free time takes in the breaks around it, so it runs to the start of the
     * next lesson. The break right before keeps its row, whose time is where
     * the free time starts. A lesson takes in the breaks between its slots:
     * its teacher decides when to have them, so the day does not claim to know.
     */
    const takenInBreaksByDay = new Map(
      schoolDays.map((day) => [
        day,
        slotsBeforeTakenInBreaks(lessonCellsOfDay(day), freeRunsOfDay(day)),
      ]),
    );

    const dayEndMinutesByDay = new Map<number, number | null>(
      schoolDays.map((day) => {
        const lastSlot = lastAttendedSlotByDay.get(day);
        return [
          day,
          lastSlot !== undefined
            ? slotRangeMinutes(timesOf(day, week), day, lastSlot).end
            : null,
        ];
      }),
    );

    const deadlinesByDay = new Map<number, readonly ScheduleDeadline[]>(
      schoolDays.map((day) => [
        day,
        holidays.has(day)
          ? []
          : deadlinesAfter(
              isoDate(dateOf(day, week)),
              dayEndMinutesByDay.get(day) ?? null,
            ),
      ]),
    );
    const deadlineMinutesByDay = new Map<number, readonly number[]>(
      schoolDays.map((day) => [
        day,
        (deadlinesByDay.get(day) ?? []).map(({ minutes }) => minutes),
      ]),
    );

    /*
     * A day shows no breaks past the last lesson the member attends, so rows
     * no day of the layout shows a break in are left out instead of staying
     * empty. While loading, every break holds its place for the skeletons.
     */
    const timesOfDay = (day: number) => timesOf(day, week);
    const buildLayout = (
      dayList: readonly number[],
      { firstSlot, lastSlot, cancelledCells }: Partial<DayCells> = {},
    ) =>
      loadingLessons.value
        ? buildScheduleLayout(timesOfDay, dayList, {
            breaksBeforeSlot: () => Infinity,
            dayEndSlots: new Set(),
            joinedSlots: new Set(),
          })
        : buildScheduleLayout(timesOfDay, dayList, {
            breaksBeforeSlot: (day) => lastAttendedSlotByDay.get(day) ?? 0,
            takenInBreaks: (day) => takenInBreaksByDay.get(day) ?? new Set(),
            dayEndSlots: new Set(
              dayList.flatMap((day) => lastAttendedSlotByDay.get(day) ?? []),
            ),
            joinedSlots: slotsJoinedToNext(dayList.flatMap(cellsOfDay)),
            minSlot: firstSlot,
            maxSlot: lastSlot,
            cancelledCells,
            deadlinesByDay: deadlineMinutesByDay,
          });

    return {
      effectiveLessons,
      groupedLessons,
      lastShownSlotByDay,
      lastAttendedSlotByDay,
      dayEndMinutesByDay,
      deadlinesByDay,
      /** Filtered, the slots without a lesson before the day's last one. */
      freeRunsOfDay,
      /** The whole week side by side, sharing its rows. */
      weekLayout: buildLayout(schoolDays),
      /** Each day on its own, as a phone shows it. */
      dayLayouts: new Map(
        schoolDays.map((day) => [
          day,
          buildLayout([day], daySlotsByDay.get(day)),
        ]),
      ),
      /** The time a cancelled lesson leaves free, if it leaves any. */
      freeTimeAfterLesson: (lesson: Lesson) =>
        freeTimeByLesson.get(lesson.id) ?? null,
    };
  });

  // Ticks on the minute, so times shown from now turn over with the clock.
  let timer: number | undefined;
  const tick = () => {
    now.value = new Date();
    timer = window.setTimeout(
      tick,
      MS_PER_MINUTE - (Date.now() % MS_PER_MINUTE),
    );
  };

  onMounted(tick);

  // A phone suspends timers in the background, so it catches up on return.
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    clearTimeout(timer);
    tick();
  });

  onUnmounted(() => {
    clearTimeout(timer);
  });

  /** Today's page, unless today is no school day. */
  const todayPage = computed(() => {
    const today = weekdayOf(now.value);
    return schoolDaysOf(todayWeek.value).includes(today)
      ? pageOfDay(today, todayWeek.value)
      : null;
  });

  const isSchoolDayOver = computed(() => {
    const day = weekdayOf(now.value);
    if (!schoolDaysOf(todayWeek.value).includes(day)) return false;
    const todaySchedule = scheduleOfWeek(todayWeek.value);
    const lessonsToday = todaySchedule.effectiveLessons.filter(
      (l) => l.day === day,
    );
    if (lessonsToday.length === 0) return false;

    const maxEndMins = Math.max(
      ...lessonsToday.map(
        (lesson) => lessonMinutes(timesOf(day, todayWeek.value), lesson).end,
      ),
      ...(todaySchedule.deadlinesByDay.get(day) ?? [])
        .filter((deadline) => !deadline.completed)
        .map(({ minutes }) => minutes),
    );
    return minutesToday.value > maxEndMins + 10;
  });

  /** The next school day once today's lessons are over or the week is. */
  const defaultPage = computed(() => {
    const page = pageOfDate(now.value);
    return isSchoolDayOver.value
      ? (pageBeside(page, 1, schoolDaysOf) ?? page)
      : page;
  });

  /** The week a glance at the schedule is about, the next one at its end. */
  const schoolWeek = computed(() => weekOfPage(defaultPage.value));
  const schoolWeekSchedule = computed(() => scheduleOfWeek(schoolWeek.value));

  return {
    isPersonalized,
    hiddenLessonCount,
    loadingSubs,
    loadingLessons,
    lessonsLoadError,
    retrySchedule,
    days,
    schoolDaysOf,
    hasSchoolOn,
    everySchoolDay: computed(() => everySchoolDay(groupSchedule.value)),
    timesOf,
    isShortDayOf,
    isFirstDayOfTimetable,
    scheduleOfWeek,
    effectiveLessons: computed(() => schoolWeekSchedule.value.effectiveLessons),
    schoolWeekSubstitutionsFailed: computed(() =>
      substitutionsFailedFor(schoolWeek.value),
    ),
    now,
    minutesToday,
    todayWeek,
    todayPage,
    schoolWeek,
    defaultPage,
    dateOf,
    dateOfPage,
    pageOfDate,
    pageOfDay,
    abWeekOf,
    weekStartOf,
    weekKeyOf,
    getDisplayName,
    formatDayName,
    formatDayDate,
    formatDayHeading,
    formatWeekMonth,
    formatDayInitials,
    lessons,
    scheduledLessonOf,
    memberSchedule,
    subjects: subjectsResult.data,
    substitutionsOf,
    substitutionsLoadedFor,
    substitutionsFailedFor,
    retrySubstitutions,
    holidayOf,
    holidaysFailedFor,
    retryHolidays,
  };
}
