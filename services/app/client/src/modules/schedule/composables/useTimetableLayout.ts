import { computed } from 'vue';
import type {
  Lesson,
  LessonGroup,
  ScheduleConfig,
} from '@/modules/schedule/types';
import { buildScheduleLayout } from '@/modules/schedule/utils/layout';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
} from '@/modules/schedule/utils/lesson';

interface TimetableLayoutOptions {
  lessons: () => Lesson[];
  days: () => readonly number[];
  config: () => ScheduleConfig;
}

/**
 * The rows and lessons of a timetable shown as it is, without the changes and
 * free time of a certain week: for all its days together and for each alone.
 */
export function useTimetableLayout({
  lessons,
  days,
  config,
}: TimetableLayoutOptions) {
  const layoutOf = (shown: readonly number[]) =>
    buildScheduleLayout(config, shown);

  const layout = computed(() => layoutOf(days()));
  const dayLayouts = computed(
    () => new Map(days().map((day) => [day, layoutOf([day])])),
  );

  /** Lessons at the same time share a cell. */
  const lessonGroups = computed(() =>
    lessonGroupsByDay(groupOverlappingLessons(lessons())),
  );

  return {
    layout,
    dayLayoutOf: (day: number) => dayLayouts.value.get(day) ?? layout.value,
    lessonGroupsOf: (day: number): readonly LessonGroup[] =>
      lessonGroups.value.get(day) ?? [],
  };
}
