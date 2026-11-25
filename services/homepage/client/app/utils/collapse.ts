// Copied from the app (services/app/client/src/common/utils/collapse.ts), with
// the app's timing; here an element only folds, it does not fade.

/** A checked task stays in place this long, so its tick registers before it leaves. */
export const CHECK_DISMISS_DELAY_MS = 400;

const COLLAPSE_MS = 360;
const COLLAPSE_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
/** Covers a transitionend that never arrives, as for an element already out of view. */
const FALLBACK_SLACK_MS = 50;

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
 * Folds an element away to nothing, so what follows it moves up with it
 * instead of jumping once it is gone. Fits a `<Transition>`'s `leave` hook.
 */
export function collapseHeight(el: Element, onCollapsed: () => void) {
  if (!(el instanceof HTMLElement) || prefersReducedMotion()) {
    onCollapsed();
    return;
  }

  el.style.height = `${el.offsetHeight}px`;
  el.style.overflow = 'hidden';
  void el.offsetHeight;

  el.style.transition = ['height', 'margin', 'padding', 'border-width']
    .map(collapseTransition)
    .join(', ');
  el.style.height = '0';
  el.style.marginBlock = '0';
  // With border-box sizing the height cannot shrink below the padding, so a
  // padded element would stall there and then snap away.
  el.style.paddingBlock = '0';
  el.style.borderBlockWidth = '0';

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    el.removeEventListener('transitionend', onEnd);
    clearTimeout(fallback);
    onCollapsed();
  };
  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'height') finish();
  };
  el.addEventListener('transitionend', onEnd);
  const fallback = setTimeout(finish, COLLAPSE_MS + FALLBACK_SLACK_MS);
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
