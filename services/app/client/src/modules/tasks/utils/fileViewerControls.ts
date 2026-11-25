import { prefersReducedMotion } from '@/common/utils/motion';
import {
  presenceBlur,
  presenceScale,
  presenceSteps,
  REFRACTION_FADE,
} from '@/common/utils/presence';

/** What of a control comes and goes, and how. */
interface ControlParts {
  /** Shrinks and grows, glass included. */
  control: HTMLElement;
  /**
   * Fade and blur, each on its own: on anything around the glass, opacity or
   * a filter would cut it off from the page behind.
   */
  faded: HTMLElement[];
  refraction: HTMLElement | null;
}

function controlParts(control: HTMLElement): ControlParts {
  const glass = control.querySelector<HTMLElement>('[data-glass]');
  const owner = glass?.parentElement ?? control;
  const content = Array.from(owner.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el !== glass,
  );
  const surface = glass?.querySelector<HTMLElement>('[data-glass-surface]');
  return {
    control,
    faded: surface ? [surface, ...content] : content,
    refraction:
      glass?.querySelector<HTMLElement>('[data-glass-refraction]') ?? null,
  };
}

/** How far the control is shown as drawn right now, 0 to 1. */
function shownNow({ faded }: ControlParts) {
  const first = faded[0];
  return first ? Number(getComputedStyle(first).opacity) : 1;
}

function cancelAll({ control, faded, refraction }: ControlParts) {
  for (const el of [control, ...faded, refraction]) {
    el?.getAnimations().forEach((animation) => animation.cancel());
  }
}

function animateControl(
  parts: ControlParts,
  from: number,
  to: number,
): Animation[] {
  const { duration, steps } = prefersReducedMotion()
    ? { duration: 0, steps: [to] }
    : presenceSteps(from, to);
  // A single keyframe would ease in from the element's own style.
  const path = steps.length > 1 ? steps : [to, to];
  // Held where it ends on the way out, until whoever hides it does.
  const timing: KeyframeAnimationOptions = {
    duration,
    easing: 'linear',
    fill: to === 0 ? 'forwards' : 'none',
  };

  const animations = [
    parts.control.animate(
      path.map((shown) => ({ scale: `${presenceScale(shown)}` })),
      timing,
    ),
    ...parts.faded.map((el) =>
      el.animate(
        path.map((shown) => ({
          opacity: shown,
          filter: `blur(${presenceBlur(shown)}px)`,
        })),
        timing,
      ),
    ),
  ];

  // Off for the whole way, and back once the control has arrived.
  if (to === 0) {
    parts.refraction?.animate({ opacity: [0, 0] }, timing);
  } else {
    parts.refraction?.animate(
      { opacity: [0, 1] },
      {
        duration: REFRACTION_FADE,
        delay: duration,
        easing: 'ease-out',
        fill: 'backwards',
      },
    );
  }

  return animations;
}

/**
 * Shows (`to` 1) or hides (`to` 0) the viewer's controls the way page
 * actions come and go: each control fades, blurs and shrinks on its own,
 * from wherever it is drawn right now, or from `from` when given.
 */
export function animateControls(
  container: HTMLElement,
  to: 0 | 1,
  { from }: { from?: number } = {},
): Animation[] {
  const hidden = getComputedStyle(container).display === 'none';
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-viewer-control]'),
  ).flatMap((control) => {
    const parts = controlParts(control);
    const start = from ?? (hidden ? 0 : shownNow(parts));
    cancelAll(parts);
    if (hidden && to === 0) return [];
    return animateControl(parts, start, to);
  });
}
