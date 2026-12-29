import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import type { Lesson } from '@/modules/schedule/types';
import type { useSchedule } from './useSchedule';
import { scheduledLessonId } from '@/modules/schedule/utils/lesson';

type ScheduleOfChanges = Pick<
  ReturnType<typeof useSchedule>,
  | 'scheduledLessonOf'
  | 'substitutionsOf'
  | 'substitutionsLoadedFor'
  | 'weekKeyOf'
  | 'formatDayHeading'
>;

/**
 * What changing a lesson for one week works on, for a lesson as the schedule
 * shows it that week.
 */
export function useScheduleLessonChange(
  schedule: ScheduleOfChanges,
  lesson: MaybeRefOrGetter<Lesson | null>,
  week: MaybeRefOrGetter<number>,
) {
  const {
    scheduledLessonOf,
    substitutionsOf,
    substitutionsLoadedFor,
    weekKeyOf,
    formatDayHeading,
  } = schedule;

  /*
   * A change targets the lesson as the weekly schedule holds it, not the copy
   * split off for the member's own course or already showing earlier changes.
   */
  const scheduledLesson = computed(() => {
    const shown = toValue(lesson);
    return shown && scheduledLessonOf(scheduledLessonId(shown), toValue(week));
  });

  const scheduledDayHeading = computed(() =>
    scheduledLesson.value
      ? formatDayHeading(scheduledLesson.value.day, toValue(week))
      : '',
  );

  const existingChange = computed(
    () =>
      substitutionsOf(toValue(week)).find(
        (sub) => sub.lessonId === scheduledLesson.value?.id,
      ) ?? null,
  );

  /*
   * The change form opens with the existing change filled in, so the lesson
   * can only be changed once its week's changes are known; otherwise saving
   * would silently replace a change the form never showed.
   */
  const changesLoaded = computed(() => substitutionsLoadedFor(toValue(week)));

  return {
    weekStart: computed(() => weekKeyOf(toValue(week))),
    scheduledLesson,
    scheduledDayHeading,
    existingChange,
    changesLoaded,
  };
}
