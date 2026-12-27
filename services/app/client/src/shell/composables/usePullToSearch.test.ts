import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, shallowRef, type EffectScope } from 'vue';
import { haptic } from '@/common/utils/haptics';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { usePullToSearch } from './usePullToSearch';

vi.mock('@/common/utils/haptics', () => ({
  prepareHaptic: vi.fn(),
  haptic: vi.fn(),
}));

describe('pull to search', () => {
  let scope: EffectScope;
  let main: HTMLElement;
  const viewport = {
    scrollY: 0,
    innerHeight: 800,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (frame: FrameRequestCallback) =>
      setTimeout(frame, 16),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
  };
  /** Between two touch events, in ms. This long, the finger counts as resting. */
  const RESTING = 200;
  let interval = RESTING;
  let time = 0;
  const finger = (clientY: number, clientX = 0) => ({ clientX, clientY });

  function touch(type: string, ...touches: ReturnType<typeof finger>[]) {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      touches,
    });
    time += interval;
    Object.defineProperty(event, 'timeStamp', { value: time });
    main.dispatchEvent(event);
    return event;
  }

  /** Pulls down by `distance` at `speed` px/ms and lets go on the move. */
  function flick(distance: number, speed: number) {
    const steps = 5;
    interval = distance / steps / speed;
    touch('touchstart', finger(100));
    for (let step = 1; step <= steps; step++)
      touch('touchmove', finger(100 + (distance * step) / steps));
    interval = 0;
    touch('touchend');
  }

  const pageOffset = () =>
    parseFloat(main.style.translate.split(' ')[1] ?? '0');

  beforeEach(() => {
    vi.useFakeTimers();
    viewport.scrollY = 0;
    interval = RESTING;
    vi.stubGlobal('window', viewport);
    vi.stubGlobal('Element', class {});
    setActivePinia(createPinia());
    main = Object.assign(new EventTarget(), { style: {} }) as HTMLElement;
    scope = effectScope();
    scope.run(() => usePullToSearch(shallowRef(main), () => true));
  });

  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('moves the page with resistance and scrubs the preview in both directions', () => {
    const search = useSearchModal();
    touch('touchstart', finger(100));
    expect(touch('touchmove', finger(200)).defaultPrevented).toBe(true);
    const halfway = pageOffset();
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(100);
    expect(search.pullProgress).toBe(0.5);
    touch('touchmove', finger(300));
    expect(search.pullProgress).toBe(1);
    const full = pageOffset();
    expect(full).toBeGreaterThan(halfway);
    expect(full).toBeLessThan(halfway * 2);
    touch('touchmove', finger(200));
    expect(search.pullProgress).toBe(0.5);
    touch('touchend');
    vi.advanceTimersByTime(80);
    expect(search.pullProgress).toBeGreaterThan(0.3);
    expect(search.pullProgress).toBeLessThan(0.5);
    vi.runAllTimers();
    expect(main.style.translate).toBe('');
    expect(search.pullProgress).toBeNull();
    expect(search.isOpen).toBe(false);
  });

  it('treats a short pull as a preview and settles gradually', () => {
    touch('touchstart', finger(100));
    touch('touchmove', finger(180));
    expect(useSearchModal().pullProgress).toBe(0.4);
    expect(haptic).not.toHaveBeenCalled();
    touch('touchend');
    vi.advanceTimersByTime(320);
    expect(main.style.translate).not.toBe('');
    expect(useSearchModal().isOpen).toBe(false);
    vi.runAllTimers();
    expect(main.style.translate).toBe('');
  });

  it.each([
    ['short but fast', 60, 1.5, true],
    ['longer and less fast', 130, 0.6, true],
    ['short and only brisk', 60, 0.6, false],
    ['slow, just before the threshold', 190, 0.2, false],
    ['fast, but barely a pull', 20, 4, false],
  ])('decides a pull by its speed too: %s', (_, distance, speed, opens) => {
    flick(distance, speed);
    expect(useSearchModal().isOpen).toBe(opens);
    expect(haptic).toHaveBeenCalledTimes(opens ? 1 : 0);
    vi.runAllTimers();
    expect(main.style.translate).toBe('');
    expect(useSearchModal().pullProgress).toBeNull();
  });

  it('carries the speed of a flick on before the page returns', () => {
    flick(60, 1.5);
    const released = pageOffset();
    const { pullProgress } = useSearchModal();
    vi.advanceTimersByTime(48);
    expect(pageOffset()).toBeGreaterThan(released);
    expect(useSearchModal().pullProgress).toBeGreaterThan(pullProgress!);
  });

  it('keeps following the finger past the threshold and springs back', () => {
    const search = useSearchModal();
    touch('touchstart', finger(100));
    touch('touchmove', finger(300));
    const threshold = pageOffset();
    expect(search.pullStretch).toBe(0);
    touch('touchmove', finger(400));
    const further = search.pullStretch;
    expect(further).toBeCloseTo(pageOffset() - threshold);
    touch('touchmove', finger(600));
    expect(search.pullStretch).toBeGreaterThan(further);
    expect(search.pullProgress).toBe(1);
    touch('touchend');
    vi.advanceTimersByTime(96);
    expect(search.pullStretch).toBeGreaterThan(0);
    expect(search.pullStretch).toBeLessThan(further * 2);
    expect(search.pullProgress).toBe(1);
    vi.runAllTimers();
    expect(search.pullProgress).toBeNull();
    expect(search.isOpen).toBe(true);
  });

  it('leaves the search alone once it is closed on its way open', () => {
    const search = useSearchModal();
    flick(60, 1.5);
    vi.advanceTimersByTime(48);
    search.close();
    vi.advanceTimersByTime(48);
    expect(search.pullProgress).toBeNull();
    expect(search.isOpen).toBe(false);
    vi.runAllTimers();
    expect(main.style.translate).toBe('');
  });

  it('opens only on release, then settles the page behind search', () => {
    touch('touchstart', finger(100));
    viewport.scrollY = -20;
    touch('touchmove', finger(310));
    touch('touchmove', finger(320));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('thresholdActivate');
    expect(useSearchModal().isOpen).toBe(false);
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(true);
    vi.runAllTimers();
    expect(useSearchModal().pullProgress).toBeNull();
    expect(main.style.translate).toBe('');
    expect(useSearchModal().isOpen).toBe(true);
  });

  it('picks up a retreating preview and cancels its old return', () => {
    const search = useSearchModal();
    touch('touchstart', finger(100));
    touch('touchmove', finger(220));
    touch('touchend');
    vi.advanceTimersByTime(96);
    const progress = search.pullProgress!;
    expect(progress).toBeGreaterThan(0);
    touch('touchstart', finger(100));
    touch('touchmove', finger(120));
    expect(search.pullProgress).toBeCloseTo(progress + 0.1);
    vi.runAllTimers();
    expect(search.pullProgress).toBeCloseTo(progress + 0.1);
    touch('touchmove', finger(310));
    touch('touchend');
    expect(search.isOpen).toBe(true);
  });

  it('can reverse a dismissal from the frame on screen', () => {
    const search = useSearchModal();
    search.open();
    search.close();
    vi.stubGlobal('document', { querySelector: () => ({}) });
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: () => '0.5',
    }));
    touch('touchstart', finger(100));
    touch('touchmove', finger(120));
    expect(search.pullProgress).toBeCloseTo(0.6);
    expect(pageOffset()).toBeLessThan(20);
    touch('touchmove', finger(200));
    expect(search.isOpen).toBe(false);
    touch('touchend');
    expect(search.isOpen).toBe(true);
  });

  it('keeps the reveal but leaves the page still with reduced motion', () => {
    vi.spyOn(viewport, 'matchMedia').mockReturnValueOnce({ matches: true });
    touch('touchstart', finger(100));
    touch('touchmove', finger(200));
    expect(useSearchModal().pullProgress).toBe(0.5);
    expect(main.style.translate).toBe('');
    touch('touchend');
    expect(useSearchModal().pullProgress).toBeNull();
  });

  it('cancels even an armed pull when the system takes the gesture', () => {
    touch('touchstart', finger(100));
    touch('touchmove', finger(320));
    touch('touchcancel');
    vi.runAllTimers();
    expect(useSearchModal().pullProgress).toBeNull();
    expect(useSearchModal().isOpen).toBe(false);
    expect(main.style.translate).toBe('');
  });

  it('lets a pull retreat below the threshold', () => {
    touch('touchstart', finger(100));
    touch('touchmove', finger(320));
    touch('touchmove', finger(120));
    touch('touchend');
    expect(haptic).toHaveBeenLastCalledWith('thresholdDeactivate');
    expect(useSearchModal().isOpen).toBe(false);
  });

  it('leaves a scroll back to the top alone', () => {
    viewport.scrollY = 50;
    touch('touchstart', finger(100));
    viewport.scrollY = 0;
    expect(touch('touchmove', finger(230)).defaultPrevented).toBe(false);
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(false);
  });

  it.each([
    ['sideways', [finger(102, 30)]],
    ['upward', [finger(80)]],
    ['multi-touch', [finger(120), finger(220)]],
  ] as const)('ignores a %s gesture even if it ends downward', (_, touches) => {
    touch('touchstart', finger(100));
    expect(touch('touchmove', ...touches).defaultPrevented).toBe(false);
    touch('touchmove', finger(320));
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(false);
  });
});
