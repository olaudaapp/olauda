import {
  BACKDROP_ALPHA,
  backdropDimAt,
  type BackdropSpec,
} from '@/common/utils/backdrop';
import { clamp } from '@/common/utils/clamp';

/** What something is looked at on, such as a picture, set on its BaseBackdrop. */
export interface ViewerBackdrop extends BackdropSpec {
  tint: keyof typeof BACKDROP_ALPHA;
}

// Only the colour and the blur come in: the element's own opacity would take
// the picture down with it, since the picture sits inside the backdrop.
export function dimKeyframes(spec: ViewerBackdrop): Keyframe[] {
  return [backdropDimAt(0, spec), backdropDimAt(1, spec)];
}

// The alpha of a computed colour: `rgba(r, g, b, a)`, `rgb(r g b / a)` or a
// plain `rgb(...)`, which is opaque.
function colorAlpha(color: string) {
  if (!color || color === 'transparent') return 0;
  const numbers = color.match(/-?[\d.]+(e-?\d+)?%?/g) ?? [];
  if (numbers.length < 4) return 1;
  const alpha = numbers[3]!;
  return alpha.endsWith('%') ? parseFloat(alpha) / 100 : parseFloat(alpha);
}

/** How strong the dim is drawn right now, mid-animation included. */
export function drawnDim(backdrop: HTMLElement, { tint }: ViewerBackdrop) {
  const alpha = colorAlpha(getComputedStyle(backdrop).backgroundColor);
  return clamp(alpha / BACKDROP_ALPHA[tint], 0, 1);
}

/** The dim as it is drawn right now, for an animation to pick up from. */
export function drawnDimKeyframe(backdrop: HTMLElement): Keyframe {
  const style = getComputedStyle(backdrop);
  const drawn =
    style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter');
  const blur = !drawn || drawn === 'none' ? 'blur(0px)' : drawn;
  return {
    backgroundColor: style.backgroundColor,
    backdropFilter: blur,
    webkitBackdropFilter: blur,
  };
}
