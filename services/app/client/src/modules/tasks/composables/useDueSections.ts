import { computed, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Task } from '@/modules/tasks/types';
import {
  dueSectionKey,
  dueSectionOf,
  firstDayOfWeek,
  formatSectionMonth,
} from '@/modules/tasks/utils/dueSection';
import {
  taskListRows,
  type TaskSection,
} from '@/modules/tasks/utils/taskListRows';

const PINNED_SECTION_KEY = 'pinned';
const SINGLE_DAY_SECTIONS = new Set<string>(['yesterday', 'today', 'tomorrow']);

/**
 * The list's rows: the tasks under a heading for each section they are due
 * in. Pinned tasks lead the list out of date order, so they are a section of
 * their own.
 */
export function useDueSections(
  groupId: string,
  items: Readonly<Ref<Task[]>>,
  isPinned: (id: string) => boolean,
) {
  const { t, locale } = useI18n();
  const { timeZoneOf } = useGroups();
  const now = useMinuteClock();
  const weekStart = computed(() => firstDayOfWeek(locale.value));

  function sectionOf(task: Task): TaskSection {
    if (isPinned(task.id)) {
      return {
        key: PINNED_SECTION_KEY,
        label: t('tasks.sections.pinned'),
      };
    }
    const timeZone = timeZoneOf(groupId);
    const section = dueSectionOf(
      new Date(task.dueDate),
      now.value,
      weekStart.value,
      timeZone,
    );
    return {
      key: dueSectionKey(section),
      label:
        section.kind === 'month'
          ? formatSectionMonth(section, locale.value, now.value, timeZone)
          : t(`tasks.sections.${section.kind}`),
      isSingleDay: SINGLE_DAY_SECTIONS.has(section.kind),
    };
  }

  const rows = computed(() => taskListRows(items.value, sectionOf));

  return { rows };
}
