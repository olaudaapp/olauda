import { Spring, type SpringConfig } from '@/common/utils/spring';

/*
 * Something appearing or leaving the way a menu does: it fades, blurs and
 * shrinks a little on its way out, and comes back the same way. Page actions
 * come and go like this, and so does anything that stands beside them.
 */

/** Fading in, about as quick as a menu opening. */
export const PRESENCE_IN: SpringConfig = { response: 0.3, dampingRatio: 1 };
/** Fading out, quicker than in, as a menu closes. */
export const PRESENCE_OUT: SpringConfig = { response: 0.2, dampingRatio: 1 };
export const PRESENCE_REST = 0.005;
/** How far something has shrunk once it has faded out entirely. */
const FADED_SCALE = 0.9;
/** How blurred its content is once it has faded out entirely, in px. */
const FADED_BLUR = 6;
/**
 * Glass refraction only fits the surface at rest, so it stays off while
 * something comes or goes and returns over this long once it is there, in ms.
 */
export const REFRACTION_FADE = 200;

/** One step of a spring sampled for Web Animations, at 60 frames a second. */
const STEP_MS = 1000 / 60;

export function presenceScale(shown: number) {
  return FADED_SCALE + (1 - FADED_SCALE) * shown;
}

/** The blur of the content at `shown`, in px. */
export function presenceBlur(shown: number) {
  return (1 - shown) * FADED_BLUR;
}

/**
 * The way from `from` to `to`, sampled evenly until the spring settles, for
 * Web Animations to play back as keyframes with linear easing between them.
 */
export function presenceSteps(
  from: number,
  to: number,
): { duration: number; steps: number[] } {
  if (from === to) return { duration: 0, steps: [to] };

  const spring = new Spring(
    to > from ? PRESENCE_IN : PRESENCE_OUT,
    PRESENCE_REST,
  );
  spring.launch(from, 0, to, 0);

  const steps: number[] = [];
  let time = 0;
  for (;;) {
    const [shown, moving] = spring.settle(time);
    steps.push(shown);
    if (!moving) break;
    time += STEP_MS;
  }
  return { duration: time, steps };
}
