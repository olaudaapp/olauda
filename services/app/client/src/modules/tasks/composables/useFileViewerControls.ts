import { onScopeDispose, ref } from 'vue';
import { allFinished } from '@/common/utils/motion';
import { animateControls } from '@/modules/tasks/utils/fileViewerControls';

const IDLE_HIDE_MS = 2000;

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
    void allFinished(animateControls(el as HTMLElement, 1)).then(done);
  }

  function onLeave(el: Element, done: () => void) {
    void allFinished(animateControls(el as HTMLElement, 0)).then(done);
  }

  onScopeDispose(stopIdleTimer);

  return { visible, show, hide, toggle, stopIdleTimer, onEnter, onLeave };
}

export type FileViewerControls = ReturnType<typeof useFileViewerControls>;
