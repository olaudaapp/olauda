import { ref, watch, type Ref } from 'vue';
import { hasSettledEntrance } from '@/common/utils/entrance';

/**
 * Cards added to a list already on screen, such as one just created or one
 * arriving through a live update. The cards a list loads with are simply
 * there: an entrance on every visit only holds up the page. A card leaves the
 * set once settled: moving a card in the list re-inserts its node, which
 * restarts its animations.
 *
 * While `held`, the list sits behind a skeleton and is still loading, so the
 * cards shown once it lifts count as loaded with the list.
 */
export function useCardEntrance(
  ids: Readonly<Ref<string[]>>,
  held: Readonly<Ref<boolean>>,
) {
  const enteringIds = ref(new Set<string>());
  let shownIds: Set<string> | null = null;

  watch(
    [ids, held],
    ([currentIds, isHeld], [, wasHeld]) => {
      if (isHeld) return;
      const currentIdSet = new Set(currentIds);
      if (shownIds && !wasHeld) {
        // A card gone before it settled never reports its end.
        const entering = new Set(
          [...enteringIds.value].filter((id) => currentIdSet.has(id)),
        );
        for (const id of currentIds) {
          if (!shownIds.has(id)) entering.add(id);
        }
        enteringIds.value = entering;
      }
      shownIds = currentIdSet;
    },
    { immediate: true },
  );

  function isEntering(id: string) {
    return enteringIds.value.has(id);
  }

  function handleEntranceEnd(event: AnimationEvent, id: string) {
    if (!hasSettledEntrance(event)) return;
    const entering = new Set(enteringIds.value);
    entering.delete(id);
    enteringIds.value = entering;
  }

  /**
   * For cards that were already there and only come into view, like the next
   * page of a list scrolled to its end, which would otherwise read as arriving.
   */
  function showWithoutEntrance(ids: Iterable<string>) {
    for (const id of ids) shownIds?.add(id);
  }

  /** For a list put away before its cards settled, so they return in place. */
  function settleAll() {
    enteringIds.value = new Set();
  }

  return {
    isEntering,
    handleEntranceEnd,
    showWithoutEntrance,
    settleAll,
  };
}
