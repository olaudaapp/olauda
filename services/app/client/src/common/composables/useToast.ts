import { reactive, readonly, ref } from 'vue';
import { haptic } from '@/common/utils/haptics';

/** An error stands out; every other toast is regular. */
export type ToastType = 'regular' | 'error';

export interface ToastProgress {
  current: number;
  total: number;
}

export interface ToastAction {
  labelKey: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
  progress?: ToastProgress;
  action?: ToastAction;
}

interface ToastOptions {
  type?: ToastType;
  duration?: number;
  progress?: ToastProgress;
  action?: ToastAction;
  /** An error the user did nothing to cause, which is shown but not felt. */
  silent?: boolean;
}

type ToastPatch = Partial<Omit<Toast, 'id'>>;

export interface ProgressToast {
  id: number;
  increment: (by?: number) => void;
  setTotal: (total: number) => void;
  settle: (message: string, options?: ToastOptions) => void;
  dismiss: () => void;
}

interface ToastInternal extends Toast {
  remainingTime: number;
  timerId?: ReturnType<typeof setTimeout>;
  lastStartTime?: number;
}

let _nextId = 1;

/** Stays until the user closes it or its cause is gone. */
const UNTIL_DISMISSED = 0;

/** Five seconds to notice a message, and the time to read it. */
const readingTimeOf = (message: string) => 5000 + message.length * 50;

const defaultDurationFor = (type: ToastType, message: string) =>
  type === 'error' ? UNTIL_DISMISSED : readingTimeOf(message);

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
    if (frontToast.duration <= 0) return;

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

function add(message: string, options: ToastOptions): number {
  const id = _nextId++;
  const {
    type = 'regular',
    duration = defaultDurationFor(type, message),
    progress,
    action,
    silent = false,
  } = options;

  if (type === 'error') {
    if (!silent) haptic('error');
    dismissRepeated(message);
  }

  state.toasts.push({
    id,
    message,
    type,
    duration,
    progress,
    action,
    remainingTime: duration,
  });
  updateTimers();
  return id;
}

function update(id: number, patch: ToastPatch): void {
  const toast = state.toasts.find((t) => t.id === id);
  if (!toast) return;

  Object.assign(toast, patch);

  if (patch.duration !== undefined) {
    clearTimeout(toast.timerId);
    toast.timerId = undefined;
    toast.lastStartTime = undefined;
    toast.remainingTime = patch.duration;
    updateTimers();
  }
}

/**
 * Creates a toast that renders a determinate progress bar instead of a message.
 * It stays until `settle()` turns it into a regular toast or `dismiss()` removes it.
 */
function progress(
  message: string,
  total: number,
  options: Omit<ToastOptions, 'progress' | 'duration' | 'action'> = {},
): ProgressToast {
  const id = add(message, {
    ...options,
    duration: 0,
    progress: { current: 0, total: Math.max(total, 0) },
  });

  const progressOf = () => state.toasts.find((t) => t.id === id)?.progress;
  const current = () => progressOf()?.current ?? 0;
  const max = () => progressOf()?.total ?? 0;

  return {
    id,
    increment: (by = 1) =>
      update(id, {
        progress: { current: Math.min(current() + by, max()), total: max() },
      }),
    setTotal: (next) =>
      update(id, {
        progress: { current: Math.min(current(), next), total: next },
      }),
    settle: (settledMessage, settledOptions = {}) => {
      const type = settledOptions.type ?? 'regular';
      if (type === 'error' && !settledOptions.silent) {
        haptic('error');
      }
      update(id, {
        message: settledMessage,
        progress: undefined,
        type,
        duration:
          settledOptions.duration ?? defaultDurationFor(type, settledMessage),
        action: settledOptions.action,
      });
    },
    dismiss: () => dismiss(id),
  };
}

function dismiss(id: number): void {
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
  for (const toast of [...state.toasts]) {
    if (toast.type === 'error' && toast.duration === UNTIL_DISMISSED) {
      update(toast.id, { duration: readingTimeOf(toast.message) });
    }
  }
}

type Opts = Omit<ToastOptions, 'type'>;

function adderOf(type: ToastType) {
  return (message: string, durationOrOpts?: number | Opts, opts?: Opts) => {
    const options =
      typeof durationOrOpts === 'number'
        ? { duration: durationOrOpts, ...opts }
        : durationOrOpts || {};
    return add(message, { ...options, type });
  };
}

const error = adderOf('error');

/**
 * Shows a regular toast when called, `toast(message)`; its other kinds and
 * the stack's controls hang off it, as in `toast.error(message)`.
 */
const toasts = readonly(state.toasts) as unknown as readonly Toast[];

const toast = Object.assign(adderOf('regular'), {
  error,
  progress,
  dismiss,
  expireErrors,
  toasts,
  setIsHovered,
});

export function useToast() {
  return toast;
}
