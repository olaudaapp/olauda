import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Router } from 'vue-router';

vi.mock('@/api/platform', () => ({ clientPlatform: 'ios' }));

type AfterEachHook = () => void;
type Tracking = typeof import('./useSystemNavigationTransition');

/** The parts of a router the tracking uses: stepping and afterEach. */
function fakeRouter() {
  const hooks: AfterEachHook[] = [];
  const go = vi.fn();
  const router = {
    go,
    back: vi.fn(),
    forward: vi.fn(),
    afterEach: (hook: AfterEachHook) => hooks.push(hook),
  };
  const navigate = () => hooks.forEach((hook) => hook());
  return { router: router as unknown as Router, go, navigate };
}

function popstate() {
  window.dispatchEvent(new Event('popstate'));
}

describe('trackSystemNavigationTransitions in the iOS app', () => {
  let tracking: Tracking;
  let router: Router;
  let go: ReturnType<typeof vi.fn>;
  let navigate: () => void;
  let isAnimatedBySystem: { readonly value: boolean };
  const root = new Set<string>();

  const holdsTransitions = () => root.has('data-system-swipe');

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    root.clear();
    vi.stubGlobal('window', new EventTarget());
    tracking = await import('./useSystemNavigationTransition');
    // Only once Vue, which reads the document as it loads, has loaded.
    vi.stubGlobal('document', {
      documentElement: {
        setAttribute: (name: string) => root.add(name),
        removeAttribute: (name: string) => root.delete(name),
      },
    });
    ({ router, go, navigate } = fakeRouter());
    tracking.trackSystemNavigationTransitions(router);
    isAnimatedBySystem = tracking.useSystemNavigationTransition();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('takes the step of a reported swipe for the system’s own', () => {
    tracking.reportSystemSwipe('began');
    tracking.reportSystemSwipe('ended');
    router.back();
    popstate();
    navigate();
    expect(isAnimatedBySystem.value).toBe(true);
  });

  it('takes a step the app did not take for a swipe’s own', () => {
    popstate();
    navigate();
    expect(isAnimatedBySystem.value).toBe(true);
  });

  it('slides the app’s own steps back', () => {
    router.back();
    expect(go).toHaveBeenCalledWith(-1);
    popstate();
    navigate();
    expect(isAnimatedBySystem.value).toBe(false);
  });

  it('slides a navigation that is no step through history', () => {
    popstate();
    navigate();
    navigate();
    expect(isAnimatedBySystem.value).toBe(false);
  });

  it('does not let a step that never arrived claim a later swipe', () => {
    router.back();
    navigate();
    popstate();
    navigate();
    expect(isAnimatedBySystem.value).toBe(true);
  });

  it('holds transitions from the swipe until the page has settled', () => {
    tracking.reportSystemSwipe('began');
    expect(holdsTransitions()).toBe(true);
    tracking.reportSystemSwipe('ended');
    popstate();
    vi.advanceTimersByTime(500);
    navigate();
    vi.advanceTimersByTime(900);
    expect(holdsTransitions()).toBe(true);
    vi.advanceTimersByTime(100);
    expect(holdsTransitions()).toBe(false);
  });

  it('releases transitions after a swipe let go', () => {
    tracking.reportSystemSwipe('began');
    tracking.reportSystemSwipe('ended');
    vi.advanceTimersByTime(1000);
    expect(holdsTransitions()).toBe(false);
  });
});
