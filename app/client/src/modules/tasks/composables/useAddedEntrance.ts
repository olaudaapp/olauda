import { onMounted, ref, watch, type Ref } from 'vue';
import { hasSettledEntrance } from '@/common/utils/entrance';

/**
 * Entries added after mount. Entries present at mount arrive with their
 * surroundings and are left alone.
 *
 * The baseline is taken in onMounted rather than at setup: callers that fill
 * their list from their own onMounted hook, registered earlier, run first.
 */
export function useAddedEntrance(ids: Readonly<Ref<string[]>>) {
  const enteringIds = ref(new Set<string>());
  let shownIds = new Set<string>();

  onMounted(() => {
    shownIds = new Set(ids.value);
  });

  watch(ids, (currentIds) => {
    const entering = new Set(enteringIds.value);
    for (const id of currentIds) {
      if (!shownIds.has(id)) entering.add(id);
    }
    shownIds = new Set(currentIds);
    enteringIds.value = entering;
  });

  function isEntering(id: string) {
    return enteringIds.value.has(id);
  }

  function handleEntranceEnd(event: AnimationEvent, id: string) {
    if (!hasSettledEntrance(event)) return;
    const entering = new Set(enteringIds.value);
    entering.delete(id);
    enteringIds.value = entering;
  }

  return { isEntering, handleEntranceEnd };
}
