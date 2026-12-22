import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './useToast';

const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/common/utils/haptics', () => ({ haptic }));

const toast = useToast();

function clearToasts() {
  toast.setIsHovered(false);
  for (const item of [...toast.toasts]) {
    toast.dismiss(item.id);
  }
}

describe('useToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearToasts();
  });

  afterEach(() => {
    clearToasts();
    vi.useRealTimers();
  });

  it('pauses behind-the-front toasts and resumes them when they return to the front', () => {
    const first = toast('First', 1000);
    vi.advanceTimersByTime(600);

    const second = toast('Second', 1000);
    vi.advanceTimersByTime(999);
    expect(toast.toasts.map((t) => t.id)).toEqual([first, second]);

    vi.advanceTimersByTime(1);
    expect(toast.toasts.map((t) => t.id)).toEqual([first]);

    vi.advanceTimersByTime(399);
    expect(toast.toasts.map((t) => t.id)).toEqual([first]);

    vi.advanceTimersByTime(1);
    expect(toast.toasts).toHaveLength(0);
  });

  it('pauses timers while hovered and resumes with the remaining time', () => {
    const id = toast('Saved', 1000);
    vi.advanceTimersByTime(400);

    toast.setIsHovered(true);
    vi.advanceTimersByTime(5000);
    expect(toast.toasts.map((t) => t.id)).toEqual([id]);

    toast.setIsHovered(false);
    vi.advanceTimersByTime(599);
    expect(toast.toasts.map((t) => t.id)).toEqual([id]);

    vi.advanceTimersByTime(1);
    expect(toast.toasts).toHaveLength(0);
  });

  it('keeps progress toasts open across increments until settled', () => {
    const upload = toast.progress('Uploading', 3);
    vi.advanceTimersByTime(10000);
    expect(toast.toasts).toHaveLength(1);

    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    upload.increment();
    upload.increment();
    expect(toast.toasts[0]?.progress).toEqual({ current: 2, total: 3 });
    expect(clearSpy).not.toHaveBeenCalled();

    upload.settle('Uploaded', { duration: 1000 });
    expect(toast.toasts[0]?.progress).toBeUndefined();
    expect(toast.toasts[0]?.message).toBe('Uploaded');

    vi.advanceTimersByTime(1000);
    expect(toast.toasts).toHaveLength(0);
  });

  it('lets the user feel an error of something they did, and nothing else', () => {
    haptic.mockClear();
    toast('Copied');
    toast.error('Not loaded', { silent: true });
    toast.progress('Uploading', 2).settle('Uploaded');
    expect(haptic).not.toHaveBeenCalled();

    toast.error('Not saved');
    toast.progress('Uploading', 2).settle('Failed', { type: 'error' });
    expect(haptic.mock.calls).toEqual([['error'], ['error']]);
  });
});
