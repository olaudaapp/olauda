import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { StorageSerializers, useLocalStorage } from '@vueuse/core';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  rememberSearch,
  searchesIn,
  type RecentSearch,
  type RecentSearchesRecord,
} from '@/modules/search/utils/recentSearches';

// Outlives the search, which unmounts before a change made as it closes would
// be written.
const record = useLocalStorage<RecentSearchesRecord | null>(
  'olauda:recent-searches',
  null,
  { serializer: StorageSerializers.object },
);

/** What the user picked from the search last, remembered on this device only. */
export function useRecentSearches() {
  const { user } = storeToRefs(useUserStore());
  const { contextGroupId } = useGroups();

  const recentSearches = computed(() =>
    searchesIn(record.value, user.value?.id, contextGroupId.value),
  );

  function remember(search: RecentSearch) {
    if (!user.value) return;
    record.value = rememberSearch(record.value, user.value.id, search);
  }

  /** Those of other groups included. */
  function clear() {
    record.value = null;
  }

  return { recentSearches, remember, clear };
}
