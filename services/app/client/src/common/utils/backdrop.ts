/**
 * Matches the blur and the colours of BaseBackdrop, so JS-driven drags and Web
 * Animations stay in step with the resting CSS and hand back to it without a
 * jump.
 */
const BACKDROP_BLUR_PX = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;

/** How opaque each is at rest, where the numbers say so. */
export const BACKDROP_ALPHA = { shade: 0.4, frost: 0.6 } as const;

const BACKDROP_COLOR = {
  // How deep it is depends on the theme, which only the CSS knows.
  depth: (strength: number) =>
    `color-mix(in srgb, var(--color-depth) ${strength * 100}%, transparent)`,
  shade: (strength: number) =>
    `rgba(0, 0, 0, ${BACKDROP_ALPHA.shade * strength})`,
  frost: (strength: number) =>
    `color-mix(in srgb, var(--color-canvas) ${BACKDROP_ALPHA.frost * strength * 100}%, transparent)`,
};

export interface BackdropSpec {
  blurSize: keyof typeof BACKDROP_BLUR_PX;
  tint: keyof typeof BACKDROP_COLOR;
}

/**
 * The shade and blur at a given `strength` (0 = clear, 1 = at rest). Touching
 * only colour and backdrop-filter leaves children inside the backdrop at full
 * opacity.
 */
export function backdropDimAt(
  strength: number,
  { blurSize, tint }: BackdropSpec,
) {
  const blur = `blur(${BACKDROP_BLUR_PX[blurSize] * strength}px)`;
  return {
    backgroundColor: BACKDROP_COLOR[tint](strength),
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
