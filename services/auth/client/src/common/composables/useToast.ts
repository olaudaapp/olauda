import { reactive, readonly, ref } from 'vue';

/** An error stands out; every other toast is regular. */
export type ToastType = 'regular' | 'error';

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastInternal extends Toast {
  remainingTime: number;
  timerId?: ReturnType<typeof setTimeout>;
  lastStartTime?: number;
}

let _nextId = 1;

const durationFor = (message: string) => 2500 + message.length * 50;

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
  if (toast.lastStartTime !== undefined) {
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

function add(message: string, type: ToastType) {
  state.toasts.push({
    id: _nextId++,
    message,
    type,
    remainingTime: durationFor(message),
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
 * Shows a regular toast when called, `toast(message)`; an error and the
 * stack's controls hang off it, as in `toast.error(message)`.
 */
const toast = Object.assign((message: string) => add(message, 'regular'), {
  error: (message: string) => add(message, 'error'),
  dismiss,
  toasts: readonly(state.toasts),
  setIsHovered,
});

export function useToast() {
  return toast;
}
