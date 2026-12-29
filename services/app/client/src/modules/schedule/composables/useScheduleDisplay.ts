import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Lesson } from '@/modules/schedule/types';
import { lessonDisplayName } from '@/modules/schedule/utils/lesson';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import {
  DEFAULT_SCHOOL_DAYS,
  formatWeekday,
} from '@/modules/schedule/utils/weekday';

/** What every schedule view needs to lay out and label lessons, without loading any. */
export function useScheduleDisplay() {
  const i18n = useI18n();
  const { t, locale } = i18n;
  const te = i18n.te.bind(i18n);
  const { activeGroup, activeGroupType } = useGroups();

  // Abitur groups schedule each course on its own, so lessons carry a course.
  const schedulesCoursesIndividually = computed(
    () => activeGroupType.value === 'abitur',
  );

  /** The weekdays the group has school on from now on, in order. */
  const days = computed(
    () => activeGroup.value?.schoolDays ?? DEFAULT_SCHOOL_DAYS,
  );

  /** What to lay out until the schedule has loaded. */
  const placeholderSchedule = computed(() =>
    scheduleOfGroup(activeGroup.value),
  );

  const formatDayName = (day: number, weekday: 'long' | 'short' = 'long') =>
    formatWeekday(day, locale.value, weekday);

  // Locales abbreviate weekdays to different lengths, some with a dot; two letters keep tabs even.
  const formatDayInitials = (day: number): string =>
    formatDayName(day, 'short').slice(0, 2);

  const getDisplayName = (lesson: Lesson): string =>
    lessonDisplayName(lesson, t, te);

  return {
    days,
    placeholderSchedule,
    schedulesCoursesIndividually,
    formatDayName,
    formatDayInitials,
    getDisplayName,
  };
}
