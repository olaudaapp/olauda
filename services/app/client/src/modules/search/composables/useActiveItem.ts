import { computed, ref, watch, type Ref } from 'vue';
import type { SearchItem } from '@/modules/search/types';
import { clamp } from '@/common/utils/clamp';

/** Follow the best match until the user picks a row. More matches can arrive
 * as group data loads, so hold that choice by id, not by position. */
export function useActiveItem(
  items: Readonly<Ref<SearchItem[]>>,
  launcher: Readonly<Ref<boolean>>,
) {
  const selectedId = ref<string>();
  const keyboard = ref(false);
  const activeIndex = computed(() => {
    if (selectedId.value) {
      const index = items.value.findIndex(
        (item) => item.id === selectedId.value,
      );
      if (index >= 0) return index;
    }
    // A blank launcher waits for a choice. A query always has a best match.
    return launcher.value ? -1 : 0;
  });
  const activeItem = computed(() => items.value[activeIndex.value]);

  function resetActive() {
    selectedId.value = undefined;
    keyboard.value = false;
  }

  watch(items, () => {
    if (selectedId.value && selectedId.value !== activeItem.value?.id)
      resetActive();
  });

  function moveActive(step: number, wrap = false) {
    const count = items.value.length;
    if (!count) return;
    const index =
      activeIndex.value < 0
        ? step > 0
          ? step - 1
          : count + step
        : activeIndex.value + step;
    const next = wrap ? (index + count) % count : clamp(index, 0, count - 1);
    selectedId.value = items.value[next]?.id;
    keyboard.value = true;
  }

  function setActive(item: SearchItem) {
    selectedId.value = item.id;
    keyboard.value = false;
  }

  return {
    activeItem,
    keyboard,
    resetActive,
    moveActive,
    setActive,
  };
}
