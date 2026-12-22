import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue';
import { prefersReducedMotion } from '@/common/utils/motion';

type ReselectHandler = () => void;

/** What the page on screen does, by the name of its tab's route. */
const handlers = new Map<string, ReselectHandler>();

export function scrollPageToTop() {
  window.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? 'instant' : 'smooth',
  });
}

/**
 * Lets the own page of `tab`, such as the schedule, decide what tapping the tab
 * again does. Without it, the page scrolls to its top.
 */
export function useTabReselect(tab: string, onReselect: ReselectHandler) {
  const register = () => handlers.set(tab, onReselect);
  // Another group's kept-alive page of the same tab may have taken over.
  const unregister = () => {
    if (handlers.get(tab) === onReselect) handlers.delete(tab);
  };

  onMounted(register);
  onActivated(register);
  onDeactivated(unregister);
  onBeforeUnmount(unregister);
}

/** Answers a tap on the tab whose own page is already on screen. */
export function reselectTab(tab: string) {
  const onReselect = handlers.get(tab) ?? scrollPageToTop;
  onReselect();
}
