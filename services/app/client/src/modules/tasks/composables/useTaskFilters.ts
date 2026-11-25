import { computed, ref, watch } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import {
  isValidType,
  type ItemType,
  type TaskTag,
} from '@/modules/tasks/types';
import { isValidTag, tagBelongsToType } from '@/modules/tasks/utils/taskTags';
import { isUuid } from '@/common/utils/uuid';

export interface TaskFilters {
  tab: ItemType;
  tag: TaskTag | '';
  showOldEntries: boolean;
  subject: string;
  hideChecked: boolean;
}

function filtersFromQuery(query: LocationQuery): TaskFilters {
  // Links from before homework and Dalton moved into tags still land on the
  // same filtered view.
  const legacyTag: TaskTag | '' =
    query.type === 'homework' || query.type === 'dalton' ? query.type : '';
  const tab: ItemType = legacyTag
    ? 'assignment'
    : isValidType(query.type)
      ? query.type
      : 'all';
  let tag: TaskTag | '' = isValidTag(query.tag) ? query.tag : legacyTag;
  if (tab !== 'all' && tag && !tagBelongsToType(tag, tab)) {
    tag = '';
  }

  return {
    tab,
    tag,
    showOldEntries: query.archived === 'true',
    // Links from before tasks referenced subjects by id carry a subject name.
    subject: isUuid(query.subject) ? query.subject : '',
    hideChecked: query.hideChecked === 'true',
  };
}

function queryFromFilters(filters: TaskFilters): LocationQuery {
  const query: LocationQuery = {};
  if (filters.tab !== 'all') query.type = filters.tab;
  if (filters.tag) query.tag = filters.tag;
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
  const tab = ref<ItemType>(initialFilters.tab);
  const tagFilter = ref<TaskTag | ''>(initialFilters.tag);
  const showOldEntries = ref(initialFilters.showOldEntries);
  const subjectFilter = ref(initialFilters.subject);
  const hideChecked = ref(initialFilters.hideChecked);

  const filters = computed<TaskFilters>(() => ({
    tab: tab.value,
    tag: tagFilter.value,
    showOldEntries: showOldEntries.value,
    subject: subjectFilter.value,
    hideChecked: hideChecked.value,
  }));

  function goTab(type: ItemType) {
    tab.value = type;
    if (
      type !== 'all' &&
      tagFilter.value &&
      !tagBelongsToType(tagFilter.value, type)
    ) {
      tagFilter.value = '';
    }
  }

  function goTag(tag: TaskTag | '') {
    tagFilter.value = tag;
  }

  function resetFilters() {
    subjectFilter.value = '';
    tagFilter.value = '';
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
      tagFilter.value = fromQuery.tag;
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
    tagFilter,
    showOldEntries,
    subjectFilter,
    hideChecked,
    filters,
    goTab,
    goTag,
    resetFilters,
  };
}
