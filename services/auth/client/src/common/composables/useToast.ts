import { reactive, readonly, ref } from 'vue';

/** An error stands out; every other toast is regular. */
export type ToastType = 'regular' | 'error';

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastInternal extends Toast {
  /** Unset while the toast stays until it is dismissed. */
  remainingTime?: number;
  timerId?: ReturnType<typeof setTimeout>;
  lastStartTime?: number;
}

let _nextId = 1;

/** Five seconds to notice a message, and the time to read it. */
const readingTimeOf = (message: string) => 5000 + message.length * 50;

const state = reactive<{ toasts: ToastInternal[] }>({
  toasts: [],
});

const isHovered = ref(false);

function setIsHovered(hovered: boolean) {
  if (isHovered.value === hovered) return;
  isHovered.value = hovered;
  updateTimers();
}

function clearToastTimer(toast: ToastInternal, now: number) {
  if (!toast.timerId) return;
  clearTimeout(toast.timerId);
  toast.timerId = undefined;
  if (toast.remainingTime !== undefined && toast.lastStartTime !== undefined) {
    toast.remainingTime -= now - toast.lastStartTime;
    toast.lastStartTime = undefined;
  }
}

function updateTimers() {
  const now = performance.now();

  for (const toast of state.toasts) {
    clearToastTimer(toast, now);
  }

  if (isHovered.value) return;

  while (state.toasts.length > 0) {
    const frontToast = state.toasts.at(-1)!;
    if (frontToast.remainingTime === undefined) return;

    if (frontToast.remainingTime <= 0) {
      state.toasts.pop();
      continue;
    }

    frontToast.lastStartTime = now;
    frontToast.timerId = setTimeout(
      () => dismiss(frontToast.id),
      frontToast.remainingTime,
    );
    return;
  }
}

/** An error that happens again replaces the last one instead of piling up. */
function dismissRepeated(message: string) {
  const repeated = state.toasts.find(
    (toast) => toast.type === 'error' && toast.message === message,
  );
  if (repeated) dismiss(repeated.id);
}

function add(message: string, type: ToastType) {
  if (type === 'error') dismissRepeated(message);
  state.toasts.push({
    id: _nextId++,
    message,
    type,
    remainingTime: type === 'error' ? undefined : readingTimeOf(message),
  });
  updateTimers();
}

function dismiss(id: number) {
  const index = state.toasts.findIndex((t) => t.id === id);
  if (index === -1) return;

  clearTimeout(state.toasts[index]?.timerId);
  state.toasts.splice(index, 1);
  updateTimers();
}

/**
 * Lets errors go after the time it takes to read them, for when the user has
 * left the page they are about.
 */
function expireErrors(): void {
  for (const toast of state.toasts) {
    if (toast.type === 'error') {
      toast.remainingTime ??= readingTimeOf(toast.message);
    }
  }
  updateTimers();
}

/**
 * Shows a regular toast when called, `toast(message)`; an error and the
 * stack's controls hang off it, as in `toast.error(message)`.
 */
const toast = Object.assign((message: string) => add(message, 'regular'), {
  error: (message: string) => add(message, 'error'),
  dismiss,
  expireErrors,
  toasts: readonly(state.toasts),
  setIsHovered,
});

export function useToast() {
  return toast;
}
