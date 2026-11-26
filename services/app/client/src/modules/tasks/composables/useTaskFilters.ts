import { computed, ref, watch } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import {
  isValidCategoryTab,
  type TaskCategoryTab,
  type TaskType,
} from '@/modules/tasks/types';
import {
  isValidTaskType,
  typeBelongsToCategory,
} from '@/modules/tasks/utils/taskTypes';
import { isUuid } from '@/common/utils/uuid';

export interface TaskFilters {
  tab: TaskCategoryTab;
  type: TaskType | '';
  showOldEntries: boolean;
  subject: string;
  hideChecked: boolean;
}

function filtersFromQuery(query: LocationQuery): TaskFilters {
  // Links from before the rename carry the category as `type` and the type
  // as `tag`; they still land on the same filtered view.
  const legacyCategory = isValidCategoryTab(query.type) ? query.type : null;
  const tab: TaskCategoryTab = isValidCategoryTab(query.category)
    ? query.category
    : (legacyCategory ?? 'all');
  const typeParam = legacyCategory ? query.tag : (query.type ?? query.tag);
  let type: TaskType | '' = isValidTaskType(typeParam) ? typeParam : '';
  if (tab !== 'all' && type && !typeBelongsToCategory(type, tab)) {
    type = '';
  }

  return {
    tab,
    type,
    showOldEntries: query.archived === 'true',
    // Links from before tasks referenced subjects by id carry a subject name.
    subject: isUuid(query.subject) ? query.subject : '',
    hideChecked: query.hideChecked === 'true',
  };
}

function queryFromFilters(filters: TaskFilters): LocationQuery {
  const query: LocationQuery = {};
  if (filters.tab !== 'all') query.category = filters.tab;
  if (filters.type) query.type = filters.type;
  if (filters.showOldEntries) query.archived = 'true';
  if (filters.subject) query.subject = filters.subject;
  if (filters.hideChecked) query.hideChecked = 'true';
  return query;
}

/** `fixedFilters` take precedence over the filters in the URL. */
export function useTaskFilters(fixedFilters: Partial<TaskFilters>) {
  const route = useRoute();
  const router = useRouter();
  const isListRoute = computed(() => route.name === 'group-tasks');

  const initialFilters = { ...filtersFromQuery(route.query), ...fixedFilters };
  const tab = ref<TaskCategoryTab>(initialFilters.tab);
  const typeFilter = ref<TaskType | ''>(initialFilters.type);
  const showOldEntries = ref(initialFilters.showOldEntries);
  const subjectFilter = ref(initialFilters.subject);
  const hideChecked = ref(initialFilters.hideChecked);

  const filters = computed<TaskFilters>(() => ({
    tab: tab.value,
    type: typeFilter.value,
    showOldEntries: showOldEntries.value,
    subject: subjectFilter.value,
    hideChecked: hideChecked.value,
  }));

  function goTab(category: TaskCategoryTab) {
    tab.value = category;
    if (
      category !== 'all' &&
      typeFilter.value &&
      !typeBelongsToCategory(typeFilter.value, category)
    ) {
      typeFilter.value = '';
    }
  }

  function goType(type: TaskType | '') {
    typeFilter.value = type;
  }

  function resetFilters() {
    subjectFilter.value = '';
    typeFilter.value = '';
    showOldEntries.value = false;
    hideChecked.value = false;
    goTab('all');
  }

  // The filters live in the list's URL. An opened task has a URL of its own,
  // so they keep their values behind it and the list comes back unchanged.
  watch(
    () => route.query,
    (query) => {
      if (!isListRoute.value) return;
      const fromQuery = filtersFromQuery(query);
      tab.value = fromQuery.tab;
      typeFilter.value = fromQuery.type;
      showOldEntries.value = fromQuery.showOldEntries;
      subjectFilter.value = fromQuery.subject;
      hideChecked.value = fromQuery.hideChecked;
    },
  );

  watch(filters, (current) => {
    if (!isListRoute.value) return;
    void router.replace({ query: queryFromFilters(current) });
  });

  return {
    tab,
    typeFilter,
    showOldEntries,
    subjectFilter,
    hideChecked,
    filters,
    goTab,
    goType,
    resetFilters,
  };
}
