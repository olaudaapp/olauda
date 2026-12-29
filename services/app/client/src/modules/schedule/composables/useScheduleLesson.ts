import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import type { Lesson } from '@/modules/schedule/types';
import { changedGroupLesson } from '@/modules/schedule/utils/substitutions';
import {
  formatMinuteRange,
  lessonMinutes,
} from '@/modules/schedule/utils/slotTimes';
import { isoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';
import { dayOfDate } from '@/modules/schedule/utils/schedulePages';
import { useSchedule } from './useSchedule';
import { useScheduleLessonChange } from './useScheduleLessonChange';
import { scheduledLessonId } from '@/modules/schedule/utils/lesson';

/**
 * One lesson as the schedule shows it in the week of a date, with that week's
 * changes applied. A change can move it to another day of the week, so it is
 * found anywhere in that week and tells the date it actually takes place.
 */
export function useScheduleLesson(
  date: MaybeRefOrGetter<string>,
  lessonId: MaybeRefOrGetter<string>,
  fromChanges: MaybeRefOrGetter<boolean>,
) {
  // Weeks count from this one, as the schedule counts them.
  const firstMonday = mondayOf(new Date());
  const linkedDay = computed(() => dayOfDate(firstMonday, toValue(date)));
  const week = computed(() => linkedDay.value?.week ?? 0);

  const schedule = useSchedule(week, {
    isWhole: computed(() => toValue(fromChanges)),
  });
  const {
    timesOf,
    loadingLessons,
    lessonsLoadError,
    scheduleOfWeek,
    substitutionsLoadedFor,
    substitutionsFailedFor,
    dateOf,
    formatDayHeading,
    getDisplayName,
    retrySchedule,
    retrySubstitutions,
  } = schedule;

  /** Changes can move the lesson, so it is only looked for once they are known. */
  const loading = computed(
    () =>
      loadingLessons.value ||
      (!!linkedDay.value &&
        !substitutionsLoadedFor(week.value) &&
        !substitutionsFailedFor(week.value)),
  );

  const weekLessons = computed(() =>
    linkedDay.value && !loading.value
      ? scheduleOfWeek(week.value).effectiveLessons
      : [],
  );

  // The member's courses can change while a link to the lesson is kept, which
  // turns a lesson for a whole subject into the copy for their own course.
  const lesson = computed((): Lesson | null => {
    const id = toValue(lessonId);
    // A group change can target a course the reader left out of their timetable.
    if (toValue(fromChanges) && linkedDay.value && !loading.value) {
      const original = schedule.scheduledLessonOf(id, week.value);
      if (!original) return null;
      const change = schedule
        .substitutionsOf(week.value)
        .find((sub) => sub.lessonId === id);
      if (!change) return original;
      return changedGroupLesson(
        original,
        change,
        schedule.subjects.value ?? [],
      );
    }
    const sameLesson = weekLessons.value.filter(
      (candidate) => scheduledLessonId(candidate) === id,
    );
    return (
      weekLessons.value.find((candidate) => candidate.id === id) ??
      sameLesson.find(({ day }) => day === linkedDay.value?.day) ??
      sameLesson[0] ??
      null
    );
  });

  const lessonDate = computed(() => {
    if (!lesson.value) return null;
    return isoDate(dateOf(lesson.value.day, week.value));
  });

  const dayLessons = computed(() =>
    weekLessons.value.filter(({ day }) => day === lesson.value?.day),
  );

  const dayHeading = computed(() =>
    lesson.value ? formatDayHeading(lesson.value.day, week.value) : '',
  );

  /** When the day's periods start and end. */
  const times = computed(
    () => lesson.value && timesOf(lesson.value.day, week.value),
  );
  const time = computed(() =>
    lesson.value && times.value
      ? formatMinuteRange(lessonMinutes(times.value, lesson.value))
      : '',
  );

  const {
    weekStart,
    scheduledLesson,
    scheduledDayHeading,
    existingChange,
    changesLoaded,
  } = useScheduleLessonChange(schedule, lesson, week);

  return {
    weekStart,
    loading,
    loadError: lessonsLoadError,
    retrySchedule,
    retrySubstitutions,
    getDisplayName,
    changesFailed: computed(() => substitutionsFailedFor(week.value)),
    lesson,
    lessonDate,
    dayLessons,
    dayHeading,
    times,
    time,
    scheduledLesson,
    scheduledDayHeading,
    existingChange,
    changesLoaded,
  };
}
