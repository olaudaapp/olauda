import { computed, ref, watch } from 'vue';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { visibleSections } from '@/modules/search/utils/sections';
import { useGroupCreateActions } from '@/modules/groups/composables/useGroupCreateActions';
import { useTouchSearch } from './useTouchSearch';
import { useActiveItem } from './useActiveItem';
import { useRecentSearches } from './useRecentSearches';
import { useRootSearchView } from './useRootSearchView';
import { usePickerSearchViews } from './usePickerSearchViews';
import type { SearchItem } from '@/modules/search/types';

/**
 * The search's state: the open view, the query filtering it and the item the
 * keyboard points at. Picking an item closes the search through `close`,
 * unless it opens another view.
 */
export function useSearchPalette(close: () => void, pageSize: () => number) {
  const searchModal = useSearchModal();

  const query = ref('');
  const mode = computed(() => searchModal.mode);
  const isNested = computed(() => mode.value !== 'default');
  const searchesContent = computed(
    () => !isNested.value && !!query.value.trim(),
  );

  const touch = useTouchSearch();
  const isBlank = computed(() => !isNested.value && !searchesContent.value);
  const launching = computed(() => !touch.value && isBlank.value);
  const browsing = computed(() => touch.value && isBlank.value);
  const createActions = useGroupCreateActions();
  const recent = useRecentSearches();
  const views = {
    default: useRootSearchView(
      { searching: searchesContent, launching, browsing },
      createActions,
      recent,
    ),
    ...usePickerSearchViews(createActions),
  };
  const view = computed(() => views[mode.value].value);
  const sections = computed(() => visibleSections(view.value, query.value));
  const items = computed(() => sections.value.flatMap(({ items }) => items));

  const { activeItem, keyboard, resetActive, moveActive, setActive } =
    useActiveItem(items, isBlank);

  let rootQuery = '';
  watch(
    [mode, () => searchModal.isOpen || searchModal.isPulling],
    ([next, active], [previous, wasActive]) => {
      if (!active) return;
      if (!wasActive) {
        // Reopening during dismissal reuses the dialog, but starts a fresh search.
        rootQuery = '';
        query.value = '';
        resetActive();
        return;
      }
      if (previous === 'default') rootQuery = query.value;
      query.value = next === 'default' ? rootQuery : '';
    },
  );
  watch([query, mode], resetActive);

  function back() {
    searchModal.mode = 'default';
  }

  let picked: SearchItem | undefined;
  function rememberPicked() {
    if (picked) recent.remember(picked);
    picked = undefined;
  }
  // Only once the search is out of sight, so its rows don't trade places while
  // it fades. Synchronous, as the search unmounts right after.
  watch(
    () => searchModal.isVisible,
    (visible) => {
      if (!visible) rememberPicked();
    },
    { flush: 'sync' },
  );

  /** A task that is merely due next was not searched for. */
  function isSearched({ id }: SearchItem) {
    return (
      searchesContent.value ||
      recent.recentSearches.value.some((search) => search.id === id)
    );
  }

  function select(item: SearchItem) {
    if (touch.value && !isNested.value && !item.unsaved && isSearched(item)) {
      rememberPicked();
      picked = item;
    }
    if ('opens' in item) {
      searchModal.mode = item.opens;
      return;
    }
    close();
    void item.run();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.isComposing) return;

    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        if (
          !launching.value ||
          query.value ||
          event.shiftKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey
        )
          return;
        moveActive(event.key === 'ArrowLeft' ? -1 : 1, true);
        break;
      case 'ArrowDown':
        moveActive(1, true);
        break;
      case 'ArrowUp':
        moveActive(-1, true);
        break;
      case 'PageDown':
      case 'PageUp':
        moveActive(event.key === 'PageDown' ? pageSize() : -pageSize());
        break;
      case 'Home':
      case 'End':
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey) return;
        moveActive(event.key === 'Home' ? -Infinity : Infinity);
        break;
      case 'Enter':
        if (activeItem.value) select(activeItem.value);
        break;
      case 'Backspace':
        if (query.value || !isNested.value) return;
        back();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return {
    query,
    touch,
    launching,
    view,
    isNested,
    sections,
    activeItem,
    keyboard,
    setActive,
    select,
    back,
    handleKeydown,
  };
}
