import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Router } from 'vue-router';

vi.mock('@/api/platform', () => ({ clientPlatform: 'ios' }));

type AfterEachHook = () => void;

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
  let router: Router;
  let go: ReturnType<typeof vi.fn>;
  let navigate: () => void;
  let isAnimatedBySystem: { readonly value: boolean };

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('window', new EventTarget());
    const tracking = await import('./useSystemNavigationTransition');
    ({ router, go, navigate } = fakeRouter());
    tracking.trackSystemNavigationTransitions(router);
    isAnimatedBySystem = tracking.useSystemNavigationTransition();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('takes a step the app did not take for the swipe’s own', () => {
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
});
