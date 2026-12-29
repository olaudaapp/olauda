import { onActivated } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

/**
 * Brings a page that is kept alive behind another one back to where it was
 * left. That place is taken before leaving: once the next page replaced it,
 * the document is too short to still be scrolled that far.
 */
export function useKeptScroll(initialTop = 0) {
  let top = initialTop;

  onBeforeRouteLeave(() => {
    top = window.scrollY;
  });

  const restore = () => window.scrollTo({ top, behavior: 'instant' });
  onActivated(restore);

  /** Returns to the top instead, as for other content than before. */
  function forget() {
    top = 0;
  }

  return { restore, forget };
}
