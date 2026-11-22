import { reactive, readonly, ref } from 'vue';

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

const defaultDurationFor = (message: string) => 2500 + message.length * 50;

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
    const frontToast = state.toasts[state.toasts.length - 1]!;
    if (frontToast.duration <= 0) return;

    if (frontToast.remainingTime <= 0) {
      state.toasts.pop();
      continue;
    }

    frontToast.lastStartTime = now;
    frontToast.timerId = setTimeout(() => {
      dismiss(frontToast.id);
    }, frontToast.remainingTime);
    return;
  }
}

function add(
  message: string,
  durationOrOptions?: number | ToastOptions,
  opts?: ToastOptions,
): number {
  const id = _nextId++;

  let options: ToastOptions = {};
  if (typeof durationOrOptions === 'number') {
    options = { duration: durationOrOptions, ...opts };
  } else if (durationOrOptions) {
    options = durationOrOptions;
  }

  const {
    type = 'regular',
    duration = defaultDurationFor(message),
    progress,
    action,
  } = options;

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
    if (toast.timerId) {
      clearTimeout(toast.timerId);
      toast.timerId = undefined;
    }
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

  const current = () =>
    state.toasts.find((t) => t.id === id)?.progress?.current ?? 0;
  const max = () => state.toasts.find((t) => t.id === id)?.progress?.total ?? 0;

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
    settle: (settledMessage, settledOptions = {}) =>
      update(id, {
        message: settledMessage,
        progress: undefined,
        type: settledOptions.type ?? 'regular',
        duration: settledOptions.duration ?? defaultDurationFor(settledMessage),
        action: settledOptions.action,
      }),
    dismiss: () => dismiss(id),
  };
}

function dismiss(id: number): void {
  const index = state.toasts.findIndex((t) => t.id === id);
  if (index === -1) return;

  const toast = state.toasts[index];
  if (toast?.timerId) {
    clearTimeout(toast.timerId);
  }
  state.toasts.splice(index, 1);
  updateTimers();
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
  toasts,
  setIsHovered,
});

export function useToast() {
  return toast;
}
