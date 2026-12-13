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
import { useSplitView } from '@/common/composables/useViewport';
import { isUuid } from '@/common/utils/uuid';

export interface TaskFilters {
  tab: TaskCategoryTab;
  type: TaskType | '';
  showOldEntries: boolean;
  allCourses: boolean;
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
    allCourses: query.allCourses === 'true',
    // Links from before tasks referenced subjects by id carry a subject name.
    subject: isUuid(query.subject) ? query.subject : '',
    hideChecked: false,
  };
}

function queryFromFilters(filters: TaskFilters): LocationQuery {
  const query: LocationQuery = {};
  if (filters.tab !== 'all') query.category = filters.tab;
  if (filters.type) query.type = filters.type;
  if (filters.showOldEntries) query.archived = 'true';
  if (filters.allCourses) query.allCourses = 'true';
  if (filters.subject) query.subject = filters.subject;
  return query;
}

/** `fixedFilters` take precedence over the filters in the URL. */
export function useTaskFilters(fixedFilters: Partial<TaskFilters>) {
  const route = useRoute();
  const router = useRouter();
  const split = useSplitView();
  const isListRoute = computed(
    () =>
      route.name === 'group-tasks' ||
      (split.value && route.name === 'group-task'),
  );

  const initialFilters = { ...filtersFromQuery(route.query), ...fixedFilters };
  const tab = ref<TaskCategoryTab>(initialFilters.tab);
  const typeFilter = ref<TaskType | ''>(initialFilters.type);
  const showOldEntries = ref(initialFilters.showOldEntries);
  const allCourses = ref(initialFilters.allCourses);
  const subjectFilter = ref(initialFilters.subject);
  const hideChecked = computed(() => initialFilters.hideChecked);

  const filters = computed<TaskFilters>(() => ({
    tab: tab.value,
    type: typeFilter.value,
    showOldEntries: showOldEntries.value,
    allCourses: allCourses.value,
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
    allCourses.value = false;
    goTab('all');
  }

  // A wide task link carries the filters of the list beside it.
  watch(
    () => route.query,
    (query) => {
      if (!isListRoute.value) return;
      const fromQuery = filtersFromQuery(query);
      tab.value = fromQuery.tab;
      typeFilter.value = fromQuery.type;
      showOldEntries.value = fromQuery.showOldEntries;
      allCourses.value = fromQuery.allCourses;
      subjectFilter.value = fromQuery.subject;
    },
  );

  const listQuery = computed(() => queryFromFilters(filters.value));
  watch(listQuery, (query) => {
    if (!isListRoute.value) return;
    if (route.name === 'group-task') {
      // A filter change starts at the first result. History navigation to
      // an already filtered task must keep the selection in its URL.
      if (router.resolve({ query }).fullPath === route.fullPath) return;
      void router.replace({
        name: 'group-tasks',
        params: { groupId: route.params.groupId },
        query,
      });
    } else {
      void router.replace({ query });
    }
  });

  return {
    tab,
    typeFilter,
    showOldEntries,
    allCourses,
    subjectFilter,
    hideChecked,
    filters,
    listQuery,
    goTab,
    goType,
    resetFilters,
  };
}
