// Copied from the app (services/app/client/src/common/utils/collapse.ts), with
// the app's timing; here an element only folds, it does not fade.

const COLLAPSE_MS = 360;
const COLLAPSE_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';

export function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A transition on `property` that runs in step with a collapse, for spacing
 * that changes because of it, so the rows below follow a single curve.
 */
export function collapseTransition(property: string) {
  return `${property} ${COLLAPSE_MS}ms ${COLLAPSE_EASING}`;
}

/**
 * Moves an element's height between two sizes on the collapse's curve.
 * `share` is the part of a full open or close the move covers: a reversal
 * midway takes that much of the duration, as a reversed CSS transition does,
 * so it stays in step with transitions from `collapseTransition`.
 */
export function animateHeight(el: HTMLElement, from: number, to: number, share = 1) {
  return el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration: COLLAPSE_MS * share,
    easing: COLLAPSE_EASING,
  });
}
