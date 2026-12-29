import { computed, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { givenHomeworkQuery } from '@/modules/home/utils/suggestionQueries';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { lessonKey, recapOf } from '@/modules/recap/utils/recapContent';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import type { DayTask } from '@/modules/schedule/utils/dayItems';
import { dayLessonRows } from '@/modules/schedule/utils/dayLessons';
import {
  mondayOf,
  parseIsoDate,
  weekdayOf,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';

/**
 * What the group has from the days a member missed, given in order as
 * YYYY-MM-DD, without the tasks `isPutAway` tells of.
 */
export function useRecap(
  missedDays: Readonly<Ref<readonly string[]>>,
  schedule: ReturnType<typeof useSchedule>,
  isPutAway: (taskId: string) => boolean,
) {
  const { t } = useI18n();
  const groupId = useGroupPageId();
  const { user } = storeToRefs(useUserStore());
  const { timeZoneOf } = useGroups();
  const { now, todayWeek, isPersonalized } = schedule;

  const taskList = (archived: boolean) =>
    useQuery(
      computed(() =>
        taskListQuery(groupId, {
          archived,
          hideChecked: false,
          personalized: isPersonalized.value,
        }),
      ),
    );
  const current = taskList(false);
  const archive = taskList(true);

  /*
   * A task moves between the two lists as it is checked off, and they reload
   * one after the other. Meanwhile it can be in both, and shows once, or in
   * neither, and stays as it was.
   */
  const tasks = computed<DayTask[]>((previous) => {
    const byId = new Map<string, DayTask>();
    const add = (entry: DayTask) => {
      if (!byId.has(entry.task.id)) byId.set(entry.task.id, entry);
    };
    current.data.value?.items.forEach((task) => add({ task, archived: false }));
    archive.data.value?.items.forEach((task) => add({ task, archived: true }));
    if (current.isFetching.value || archive.isFetching.value) {
      previous?.forEach(add);
    }
    return [...byId.values()];
  });

  const library = useNoteLibrary(groupId);
  /** The library also holds the other courses of the member's levels. */
  const notes = computed(() =>
    isPersonalized.value
      ? library.notes.value.filter(({ takesCourse }) => takesCourse)
      : library.notes.value,
  );

  // Says more about a lesson if it can, so it never holds the page up.
  const homework = useQuery(
    computed(() => ({
      ...givenHomeworkQuery(groupId, {
        from: missedDays.value[0] ?? '',
        to: missedDays.value.at(-1) ?? '',
      }),
      enabled: missedDays.value.length > 0,
      placeholderData: keepPreviousData,
    })),
  );
  const gaveHomework = computed(
    () =>
      new Map(
        homework.data.value?.map(({ lessonId, lessonDate, gaveHomework }) => [
          lessonKey(lessonId, lessonDate),
          gaveHomework,
        ]),
      ),
  );

  const weekOf = (date: Date) =>
    todayWeek.value + weeksBetween(mondayOf(now.value), mondayOf(date));

  const takenCourseIds = computed(
    () => new Set(user.value?.courses.map(({ courseId }) => courseId)),
  );

  const recap = computed(() =>
    recapOf(missedDays.value, {
      lessonsOn: (date) => {
        const day = parseIsoDate(date);
        return schedule
          .scheduleOfWeek(weekOf(day))
          .effectiveLessons.filter((lesson) => lesson.day === weekdayOf(day));
      },
      rowsOn: (date) => {
        const day = parseIsoDate(date);
        return dayLessonRows(
          schedule.scheduleOfWeek(weekOf(day)).groupedLessons,
          weekdayOf(day),
          takenCourseIds.value,
        );
      },
      hasSchoolOn: (date) => {
        const day = parseIsoDate(date);
        return (
          schedule.hasSchoolOn(date) &&
          !schedule.holidayOf(weekdayOf(day), weekOf(day))
        );
      },
      tasks: tasks.value.filter(({ task }) => !isPutAway(task.id)),
      notes: notes.value,
      gaveHomework: gaveHomework.value,
      timesOn: (date) => {
        const day = parseIsoDate(date);
        return schedule.timesOf(weekdayOf(day), weekOf(day));
      },
      courses: user.value?.courses ?? [],
      timeZone: timeZoneOf(groupId),
    }),
  );

  const loading = computed(
    () =>
      schedule.loadingLessons.value ||
      current.isPending.value ||
      archive.isPending.value ||
      library.loading.value,
  );

  /** Whether a day's lessons may still change, as the changes of its week load. */
  const isDayLoading = (date: string) => {
    const week = weekOf(parseIsoDate(date));
    return (
      !schedule.substitutionsLoadedFor(week) &&
      !schedule.substitutionsFailedFor(week)
    );
  };

  function retryTasks() {
    if (current.isLoadingError.value) void current.refetch();
    if (archive.isLoadingError.value) void archive.refetch();
  }

  /** What could not be loaded, and so is missing without anything else saying so. */
  const loadErrors = computed(() => {
    const weeks = missedDays.value.map((date) => weekOf(parseIsoDate(date)));
    return [
      {
        text: t('schedule.errors.load'),
        failed: schedule.lessonsLoadError.value,
        retry: schedule.retrySchedule,
      },
      {
        text: t('schedule.errors.load_changes'),
        failed: weeks.some(schedule.substitutionsFailedFor),
        retry: schedule.retrySubstitutions,
      },
      {
        text: t('schedule.errors.load_holidays'),
        failed: weeks.some(schedule.holidaysFailedFor),
        retry: schedule.retryHolidays,
      },
      {
        text: t('tasks.errors.load'),
        failed: current.isLoadingError.value || archive.isLoadingError.value,
        retry: retryTasks,
      },
      {
        text: t('notes.errors.load'),
        failed: library.loadError.value,
        retry: library.reload,
      },
    ].filter(({ failed }) => failed);
  });

  return { recap, loading, isDayLoading, loadErrors };
}
