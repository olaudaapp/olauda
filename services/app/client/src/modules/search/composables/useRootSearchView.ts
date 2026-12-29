import { computed, type ComputedRef, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GroupCreateAction } from '@/modules/groups/composables/useGroupCreateActions';
import type {
  SearchItem,
  SearchSection,
  SearchView,
} from '@/modules/search/types';
import { useContentSearchItems } from './useContentSearchItems';
import type { useRecentSearches } from './useRecentSearches';
import { useSearchActions } from './useSearchActions';
import { useSearchPages } from './useSearchPages';

/** Before typing on touch; more would not fit above the on-screen keyboard. */
const LISTED_ITEMS = 6;

/**
 * The search's full list: once `searching`, every page and app-wide action the
 * user may reach and the content it finds. Before that, a keyboard is
 * `launching` pages and actions. On touch the tab bar and the menus lead to
 * those, so `browsing` lists the recent searches instead, or while there are
 * none, the tasks due next.
 */
export function useRootSearchView(
  {
    searching,
    launching,
    browsing,
  }: Record<'searching' | 'launching' | 'browsing', Readonly<Ref<boolean>>>,
  createActions: ComputedRef<GroupCreateAction[]>,
  { recentSearches, clear }: ReturnType<typeof useRecentSearches>,
): ComputedRef<SearchView> {
  const { t } = useI18n();
  const pages = useSearchPages();
  const actions = useSearchActions(launching, createActions);
  const content = useContentSearchItems(searching, browsing, recentSearches);

  const recentItems = computed<SearchItem[]>(() => {
    const items: SearchItem[] = [
      ...pages.value,
      ...actions.value,
      ...content.items.value,
    ];
    const byId = new Map(items.map((item) => [item.id, item]));
    return recentSearches.value.flatMap(({ id }) => byId.get(id) ?? []);
  });

  // Waits for all it lists, so no row pushes another aside as it arrives.
  const browsedSection = computed<SearchSection>(() => {
    if (content.loading.value) return { items: [] };
    const [title, items] = recentItems.value.length
      ? [t('search.palette.recent'), recentItems.value]
      : [t('search.palette.upcoming'), content.upcoming.value];
    return {
      title,
      items: items
        .slice(0, LISTED_ITEMS)
        .map((item) => ({ ...item, searchOnly: false })),
    };
  });

  const sections = computed<SearchSection[]>(() => {
    if (browsing.value) return [browsedSection.value];
    const pageSection = {
      title: t('search.palette.pages'),
      items: pages.value,
    };
    const actionSection = {
      title: t('search.palette.actions'),
      items: actions.value,
    };
    return launching.value
      ? [actionSection, pageSection]
      : [pageSection, actionSection, { items: content.items.value }];
  });

  return computed(() => ({
    title: t('search.palette.title'),
    placeholder: t('search.palette.placeholder'),
    resultsTitle: t('search.palette.results'),
    loading: content.loading.value,
    sections: sections.value,
    clear:
      browsing.value && !content.loading.value && recentItems.value.length
        ? clear
        : undefined,
  }));
}
