import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useQueries } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroupSetup } from '@/modules/groups/composables/useGroupSetup';
import { useDaltonTime } from '@/modules/schedule/composables/useDaltonTime';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { freeDaysAround } from '@/modules/schedule/utils/freeDays';
import { holidayOn } from '@/modules/schedule/utils/holidays';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import {
  addDays,
  isoDate,
  mondayOf,
  weekdayOf,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';
import type { Tasks } from '@/modules/tasks/composables/useTasks';
import { memberExams } from '@/modules/home/utils/exams';
import { addedByOthersSince } from '@/modules/home/utils/news';
import {
  greetingGroupsOf,
  homeMomentOf,
  type HomeDay,
  type HomeFacts,
} from '@/modules/home/utils/moments';
import { useHomeVisit } from './useHomeVisit';

/**
 * What the member is likely up to right now, told by the clock, their
 * timetable, holidays and exams, and what home shows them for it.
 */
export function useHomeMoment(
  schedule: ReturnType<typeof useSchedule>,
  tasks: Tasks,
) {
  const groupId = useGroupPageId();
  const { findGroup, timeZoneOf } = useGroups();
  const { user } = storeToRefs(useUserStore());
  const { daltonTime } = useDaltonTime();
  const { now, days } = schedule;
  const { visitId, lastVisit } = useHomeVisit(now);

  const thisYear = now.value.getFullYear();
  const holidayResults = useQueries({
    queries: [thisYear, thisYear + 1].map((year) =>
      holidaysQuery(groupId, year),
    ),
  });
  const holidays = computed(() =>
    holidayResults.value.flatMap((result) => result.data ?? []),
  );

  const hasTimetable = computed(
    () =>
      schedule.lessons.value.length > 0 || schedule.hiddenLessonCount.value > 0,
  );

  const weekOf = (date: Date) =>
    schedule.todayWeek.value +
    weeksBetween(mondayOf(now.value), mondayOf(date));
  const timesOn = (date: Date) =>
    schedule.timesOf(weekdayOf(date), weekOf(date));

  const lessonsOn = (date: Date) =>
    schedule
      .scheduleOfWeek(weekOf(date))
      .effectiveLessons.filter((lesson) => lesson.day === weekdayOf(date));

  function homeDayOf(date: Date): HomeDay {
    const lessons = lessonsOn(date)
      .filter((lesson) => !lesson.cancelled && !lesson.outsideCourseSelection)
      .map((lesson) => lessonMinutes(timesOn(date), lesson))
      .sort((a, b) => a.start - b.start);
    const iso = isoDate(date);
    return {
      date: iso,
      hasSchool: hasTimetable.value
        ? lessons.length > 0
        : days.value.includes(weekdayOf(date)) &&
          !holidayOn(holidays.value, iso),
      lessons,
    };
  }

  // Until the member picked their courses, any lesson or exam may be another
  // course's.
  const coursesKnown = computed(() => {
    const setup = findGroup(groupId)?.courseSetup;
    return setup === 'done' || setup === 'not_needed';
  });

  const today = computed(() => homeDayOf(now.value));

  /** In minutes since midnight; null on a day without lessons. */
  const schoolEndMinutes = computed(() => {
    const { lessons } = today.value;
    return lessons.length > 0
      ? Math.max(...lessons.map(({ end }) => end))
      : null;
  });
  const isSchoolOver = computed(
    () =>
      schoolEndMinutes.value !== null &&
      schoolEndMinutes.value <= schedule.minutesToday.value,
  );

  const exams = computed(() =>
    memberExams(
      coursesKnown.value ? tasks.filteredItems.value : [],
      now.value,
      {
        date: today.value.date,
        lessons: lessonsOn(now.value),
        config: timesOn(now.value),
        courses: user.value?.courses ?? [],
        timeZone: timeZoneOf(groupId),
      },
      schoolEndMinutes.value,
    ),
  );

  const setup = useGroupSetup(groupId, () => hasTimetable.value);

  const hasNewTasks = computed(
    () =>
      !!lastVisit.value &&
      addedByOthersSince(
        tasks.filteredItems.value,
        lastVisit.value,
        user.value?.id,
      ).length > 0,
  );

  const facts = computed<HomeFacts>(() => {
    const tomorrow = addDays(now.value, 1);
    const { next, done } = exams.value;
    return {
      now: now.value,
      hasTimetable: hasTimetable.value,
      timetableFailed: schedule.lessonsLoadError.value,
      knowsOwnLessons: coursesKnown.value,
      today: today.value,
      tomorrow: homeDayOf(tomorrow),
      freeDays: freeDaysAround(now.value, holidays.value, days.value),
      freeDaysFromTomorrow: freeDaysAround(
        tomorrow,
        holidays.value,
        days.value,
      ),
      exam: next && { id: next.task.id, date: next.date },
      examDone: !!done,
      isDalton: !!daltonTime.value?.hasStarted,
      lastVisit: lastVisit.value,
      hasNewTasks: hasNewTasks.value,
      // Lessons that failed to load are not missing.
      needsSetup:
        setup.nextStep.value !== null && !schedule.lessonsLoadError.value,
      isAlone: setup.isAlone.value,
    };
  });

  /** Whether everything the moment depends on is as known as it gets. */
  const isSettled = computed(
    () =>
      !schedule.loadingLessons.value &&
      !schedule.loadingSubs.value &&
      !tasks.initialLoad.value &&
      !setup.checkingAlone.value &&
      holidayResults.value.every((result) => !result.isPending),
  );

  const moment = computed(() =>
    isSettled.value ? homeMomentOf(facts.value) : null,
  );
  const greetingGroups = computed(() =>
    moment.value ? greetingGroupsOf(moment.value.kind, facts.value) : [],
  );

  return {
    moment,
    facts,
    setup,
    isSchoolOver,
    greetingGroups,
    /** The exam the day is about: the next one, or the one just over. */
    exam: computed(() => exams.value.done ?? exams.value.next?.task ?? null),
    visitId,
  };
}
