import { computed, type Ref } from 'vue';
import { useLocalStorage } from '@vueuse/core';
import { useQuery } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useDaltonTime } from '@/modules/schedule/composables/useDaltonTime';
import type { TaskCategoryTab, TaskType } from '@/modules/tasks/types';
import { taskListQuery } from '@/modules/tasks/utils/taskQueries';

// Only on this device: a hint for one lesson is not worth saving to the
// account, so another device may show it again.
const DISMISSED_STORAGE_KEY = 'olauda:dismissed-dalton-banners';

/**
 * Points to the member's open Dalton tasks while Dalton is coming up or
 * running. Without any, there is nothing to point to.
 */
export function useDaltonBanner(
  typeFilter: Readonly<Ref<TaskType | ''>>,
  goTab: (category: TaskCategoryTab) => void,
  goType: (type: TaskType | '') => void,
) {
  const groupId = useGroupPageId();
  const { findGroup } = useGroups();
  const { daltonTime } = useDaltonTime();
  const dismissed = useLocalStorage<string[]>(DISMISSED_STORAGE_KEY, []);

  /** One Dalton time of one group on one day, dismissed on its own. */
  const daltonTimeKey = computed(() => {
    const time = daltonTime.value;
    return time && `${groupId}:${time.date}:${time.firstSlot}`;
  });

  const isDismissed = computed(
    () =>
      !!daltonTimeKey.value && dismissed.value.includes(daltonTimeKey.value),
  );

  // Only asked for around Dalton, and the same list the Dalton filter loads.
  const openDaltonTasks = useQuery(
    computed(() => ({
      ...taskListQuery(groupId, {
        category: 'assignment',
        type: 'dalton',
        archived: false,
        hideChecked: true,
        personalized: findGroup(groupId)?.personalized ?? false,
      }),
      enabled: !!daltonTimeKey.value && !isDismissed.value,
    })),
  );
  const hasOpenDaltonTasks = computed(
    () => (openDaltonTasks.data.value?.items.length ?? 0) > 0,
  );

  const showDaltonBanner = computed(
    () =>
      !!daltonTimeKey.value &&
      typeFilter.value !== 'dalton' &&
      !isDismissed.value &&
      hasOpenDaltonTasks.value,
  );

  function dismissDaltonBanner() {
    const key = daltonTimeKey.value;
    const date = daltonTime.value?.date;
    if (!key || !date) return;
    // Earlier days' entries can never match again.
    dismissed.value = [
      ...dismissed.value.filter((entry) => entry.includes(`:${date}:`)),
      key,
    ];
  }

  function showDaltonTasks() {
    goTab('assignment');
    goType('dalton');
    dismissDaltonBanner();
  }

  return { daltonTime, showDaltonBanner, dismissDaltonBanner, showDaltonTasks };
}
