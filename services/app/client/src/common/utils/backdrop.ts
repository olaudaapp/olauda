/**
 * Matches BaseBackdrop's Tailwind utilities (`backdrop-blur-{sm,md,lg}` and
 * `bg-black/{25,40}`), so JS-driven drags and Web Animations stay in step with
 * the resting CSS and hand back to it without a jump.
 */
export const BACKDROP_BLUR_PX = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;

export const BACKDROP_SHADE_ALPHA = {
  light: 0.25,
  heavy: 0.4,
} as const;

export type BackdropBlurSize = keyof typeof BACKDROP_BLUR_PX;
export type BackdropOpacity = keyof typeof BACKDROP_SHADE_ALPHA;

export interface BackdropSpec {
  blurSize: BackdropBlurSize;
  opacity: BackdropOpacity;
}

/**
 * The shade and blur at a given `strength` (0 = clear, 1 = at rest). Touching
 * only colour and backdrop-filter leaves children inside the backdrop at full
 * opacity.
 */
export function backdropDimAt(
  strength: number,
  { blurSize, opacity }: BackdropSpec,
) {
  const blur = `blur(${BACKDROP_BLUR_PX[blurSize] * strength}px)`;
  return {
    backgroundColor: `rgba(0, 0, 0, ${BACKDROP_SHADE_ALPHA[opacity] * strength})`,
    backdropFilter: blur,
    webkitBackdropFilter: blur,
  };
}

export function backdropTransition(durationMs: number, easing = 'ease-out') {
  return (
    `background-color ${durationMs}ms ${easing}, ` +
    `backdrop-filter ${durationMs}ms ${easing}, ` +
    `-webkit-backdrop-filter ${durationMs}ms ${easing}`
  );
}

export function applyBackdropDim(
  el: HTMLElement,
  strength: number,
  spec: BackdropSpec,
  transition: string | null = null,
) {
  const dim = backdropDimAt(strength, spec);
  el.style.transition = transition ?? 'none';
  el.style.backgroundColor = dim.backgroundColor;
  el.style.backdropFilter = dim.backdropFilter;
  el.style.setProperty('-webkit-backdrop-filter', dim.webkitBackdropFilter);
}

export function clearBackdropDim(el: HTMLElement) {
  el.style.transition = '';
  el.style.backgroundColor = '';
  el.style.backdropFilter = '';
  el.style.setProperty('-webkit-backdrop-filter', '');
}
