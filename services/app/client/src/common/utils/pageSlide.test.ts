import { describe, expect, it } from 'vitest';
import { pageSlideClasses, shouldAnimatePageSlide } from './pageSlide';

describe('shouldAnimatePageSlide', () => {
  const context = (
    isMobileViewport: boolean,
    isNative: boolean,
    isAnimatedBySystem = false,
  ) => ({ isMobileViewport, isNative, isAnimatedBySystem });

  it('never animates on wider viewports', () => {
    expect(shouldAnimatePageSlide('forward', context(false, false))).toBe(
      false,
    );
    expect(shouldAnimatePageSlide('backward', context(false, false))).toBe(
      false,
    );
    expect(shouldAnimatePageSlide('forward', context(false, true))).toBe(false);
    expect(shouldAnimatePageSlide('backward', context(false, true))).toBe(
      false,
    );
  });

  it('never animates without a direction', () => {
    expect(shouldAnimatePageSlide(null, context(true, false))).toBe(false);
    expect(shouldAnimatePageSlide(null, context(true, true))).toBe(false);
  });

  it('animates only forward in the web browser on narrow screens', () => {
    expect(shouldAnimatePageSlide('forward', context(true, false))).toBe(true);
    expect(shouldAnimatePageSlide('backward', context(true, false))).toBe(
      false,
    );
  });

  it('animates both directions in the native apps on narrow screens', () => {
    expect(shouldAnimatePageSlide('forward', context(true, true))).toBe(true);
    expect(shouldAnimatePageSlide('backward', context(true, true))).toBe(true);
  });

  it('never animates what the browser animated itself', () => {
    expect(shouldAnimatePageSlide('backward', context(true, true, true))).toBe(
      false,
    );
    expect(shouldAnimatePageSlide('forward', context(true, true, true))).toBe(
      false,
    );
    expect(shouldAnimatePageSlide('forward', context(true, false, true))).toBe(
      false,
    );
  });
});

describe('pageSlideClasses', () => {
  it('slides the entering page in over the leaving page when going forward', () => {
    const classes = pageSlideClasses('forward');
    expect(classes.enterActive).toContain('z-(--z-base)');
    expect(classes.enterActive).toContain('bg-canvas');
    expect(classes.enterFrom).toContain('translate-x-full');
    expect(classes.leaveActive).toContain('absolute!');
    expect(classes.leaveActive).toContain('isolate');
    expect(classes.leaveTo).toContain('translate-x-(--page-push-shift)');
  });

  it('slides the leaving page off over the entering page when going backward', () => {
    const classes = pageSlideClasses('backward');
    expect(classes.enterActive).toContain('isolate');
    expect(classes.enterFrom).toContain('translate-x-(--page-push-shift)');
    expect(classes.leaveActive).toContain('absolute!');
    expect(classes.leaveActive).toContain('z-(--z-base)');
    expect(classes.leaveActive).toContain('bg-canvas');
    expect(classes.leaveTo).toContain('translate-x-full');
  });
});
