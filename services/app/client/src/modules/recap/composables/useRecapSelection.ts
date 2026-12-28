import { computed, ref, watch, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { recapDaysOf, toggleRecapDay } from '@/modules/recap/utils/recapDays';
import { recapRoute } from '@/modules/recap/utils/routes';

const isSameDays = (a: readonly string[], b: readonly string[]) =>
  a.join() === b.join();

/**
 * The days picked, which the address keeps, so reloading or stepping back
 * from an opened note shows them again.
 *
 * `fallback` takes the place of a link without a day the recap has, undefined
 * until that is known.
 */
export function useRecapSelection(
  isAvailable: (date: string) => boolean,
  fallback: Readonly<Ref<string | null | undefined>>,
) {
  const route = useRoute();
  const router = useRouter();
  const groupId = useGroupPageId();

  /** Kept alive behind a lesson opened from it, the page stays on its days. */
  const isShown = () => route.name === 'group-recap';

  const picked = ref(recapDaysOf(route.query.days));
  /** Deselecting every day is a choice too, which nothing fills in again. */
  const hasChosen = ref(false);

  function shownDays(): string[] {
    if (fallback.value === undefined) return picked.value;
    const available = picked.value.filter(isAvailable);
    return available.length > 0 || hasChosen.value || !fallback.value
      ? available
      : [fallback.value];
  }
  // Kept as it is while the same days come out: what they need to load is
  // told by them, and tells in turn which days there are.
  const days = computed<string[]>((previous) => {
    const shown = shownDays();
    return previous && isSameDays(previous, shown) ? previous : shown;
  });

  function toggle(day: string) {
    picked.value = toggleRecapDay(days.value, day);
    hasChosen.value = true;
  }

  watch(days, (current) => {
    const link = recapRoute(groupId, current);
    if (isShown() && router.resolve(link).fullPath !== route.fullPath) {
      void router.replace(link);
    }
  });

  // Another link to the recap, while it is open.
  watch(
    () => route.query.days,
    (query) => {
      if (!isShown() || !query) return;
      const linked = recapDaysOf(query);
      if (!isSameDays(linked, days.value)) picked.value = linked;
    },
  );

  return { days, toggle };
}
