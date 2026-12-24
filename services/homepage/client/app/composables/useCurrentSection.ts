/** How far down the window a section's top has to be for it to count as reached. */
const REACHED_AT = 0.25;

/**
 * The section of a long page the reader is in, for its table of contents. The
 * last ones can be too short to ever reach the top, so the end of the page
 * counts as the last.
 */
export function useCurrentSection<Id extends string>(ids: readonly [Id, ...Id[]]) {
  const current = ref<Id>(ids[0]);

  function update() {
    const { scrollHeight } = document.documentElement;
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= scrollHeight - 1) {
      current.value = ids.at(-1) ?? ids[0];
      return;
    }
    const line = window.innerHeight * REACHED_AT;
    current.value =
      ids.findLast((id) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top <= line;
      }) ?? ids[0];
  }

  onMounted(update);
  useEventListener(['scroll', 'resize'], update, { passive: true });

  return current;
}
