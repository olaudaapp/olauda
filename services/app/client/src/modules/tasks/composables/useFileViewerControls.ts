import { onScopeDispose, ref } from 'vue';
import { animateControls } from '@/modules/tasks/utils/fileViewerControls';

const IDLE_HIDE_MS = 2000;

// allSettled, not all: a cancelled animation rejects straight away, and one
// direction cut short by the other still has to hand back to Vue.
function whenSettled(animations: Animation[], done: () => void) {
  void Promise.allSettled(
    animations.map((animation) => animation.finished),
  ).then(done);
}

/** The buttons over the picture, which step aside once the viewer sits idle. */
export function useFileViewerControls() {
  const visible = ref(true);
  let hideTimeout: ReturnType<typeof setTimeout> | null = null;

  function stopIdleTimer() {
    if (hideTimeout) clearTimeout(hideTimeout);
    hideTimeout = null;
  }

  function show() {
    visible.value = true;
    stopIdleTimer();
    hideTimeout = setTimeout(() => {
      hideTimeout = null;
      visible.value = false;
    }, IDLE_HIDE_MS);
  }

  function hide() {
    stopIdleTimer();
    visible.value = false;
  }

  function toggle() {
    if (visible.value) hide();
    else show();
  }

  // Transition hooks for `visible`: the controls come and go like page actions.
  function onEnter(el: Element, done: () => void) {
    whenSettled(animateControls(el as HTMLElement, 1), done);
  }

  function onLeave(el: Element, done: () => void) {
    whenSettled(animateControls(el as HTMLElement, 0), done);
  }

  onScopeDispose(stopIdleTimer);

  return { visible, show, hide, toggle, stopIdleTimer, onEnter, onLeave };
}

export type FileViewerControls = ReturnType<typeof useFileViewerControls>;
