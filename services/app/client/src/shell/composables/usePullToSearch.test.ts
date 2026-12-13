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
  const viewport = { scrollY: 0 };
  const finger = (clientY: number, clientX = 0) => ({ clientX, clientY });

  function touch(type: string, ...touches: ReturnType<typeof finger>[]) {
    main.dispatchEvent(Object.assign(new Event(type), { touches }));
  }

  beforeEach(() => {
    viewport.scrollY = 0;
    vi.stubGlobal('window', viewport);
    vi.stubGlobal('Element', class {});
    setActivePinia(createPinia());
    main = new EventTarget() as HTMLElement;
    scope = effectScope();
    scope.run(() => usePullToSearch(shallowRef(main), () => true));
  });

  afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('opens only on release and allows the page to bounce above the top', () => {
    touch('touchstart', finger(100));
    viewport.scrollY = -20;
    touch('touchmove', finger(190));
    touch('touchmove', finger(200));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('thresholdActivate');
    expect(useSearchModal().isOpen).toBe(false);
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(true);
  });

  it('lets a pull retreat below the threshold', () => {
    touch('touchstart', finger(100));
    touch('touchmove', finger(200));
    touch('touchmove', finger(120));
    touch('touchend');
    expect(haptic).toHaveBeenLastCalledWith('thresholdDeactivate');
    expect(useSearchModal().isOpen).toBe(false);
  });

  it('leaves a scroll back to the top alone', () => {
    viewport.scrollY = 50;
    touch('touchstart', finger(100));
    viewport.scrollY = 0;
    touch('touchmove', finger(230));
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(false);
  });

  it.each([
    ['sideways', [finger(102, 30)]],
    ['upward', [finger(80)]],
    ['multi-touch', [finger(120), finger(220)]],
  ] as const)('ignores a %s gesture even if it ends downward', (_, touches) => {
    touch('touchstart', finger(100));
    touch('touchmove', ...touches);
    touch('touchmove', finger(200));
    touch('touchend');
    expect(useSearchModal().isOpen).toBe(false);
  });
});
