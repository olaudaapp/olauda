import {
  allFinished,
  GLIDE_EASING,
  prefersReducedMotion,
} from '@/common/utils/motion';
import { springTiming, type SpringConfig } from '@/common/utils/spring';
import { backdropDimAt } from '@/common/utils/backdrop';
import {
  dimKeyframes,
  drawnDimKeyframe,
  type ViewerBackdrop,
} from '@/common/utils/viewerBackdrop';
import { animateControls } from '@/common/utils/viewerControls';

/** As BaseAvatarViewer sets its BaseBackdrop. */
export const PICTURE_BACKDROP: ViewerBackdrop = {
  blurSize: 'lg',
  tint: 'frost',
};

/** Growing, the picture swings a hair past its size, as something with weight. */
const OPEN_SPRING: SpringConfig = { response: 0.42, dampingRatio: 0.82 };
// Shorter and without a swing, which would show as a gap around the place the
// picture lands in.
const CLOSE_TIMING: KeyframeAnimationOptions = {
  duration: 360,
  easing: GLIDE_EASING,
  // Held, or the picture would be large again for a frame before it unmounts.
  fill: 'forwards',
};
const FADE_MS = 300;

interface ViewerParts {
  backdrop: HTMLElement;
  /** What a swipe moves. */
  stage: HTMLElement;
  /** What flies. It is as wide as it is high, like where it came from. */
  picture: HTMLElement;
}

// Read from the DOM, as Vue clears template refs before the close has run.
function partsOf(backdrop: HTMLElement): ViewerParts {
  return {
    backdrop,
    stage: backdrop.querySelector<HTMLElement>('[data-viewer-stage]')!,
    picture: backdrop.querySelector<HTMLElement>('[data-viewer-picture]')!,
  };
}

/** The transform that draws what lies at `rest` at `target` instead. */
export function placedAt(target: DOMRect, rest: DOMRect) {
  const dx = target.left + target.width / 2 - (rest.left + rest.width / 2);
  const dy = target.top + target.height / 2 - (rest.top + rest.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${target.width / rest.width})`;
}

/** Where to fly from or to, or null for a place that is not on screen. */
export function flightRect(origin: HTMLElement | null): DOMRect | null {
  if (!origin || prefersReducedMotion()) return null;
  const rect = origin.getBoundingClientRect();
  const isOnScreen =
    rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
  return isOnScreen ? rect : null;
}

/**
 * Grows the picture out of `from` while the page behind it steps back. Without
 * a place to grow out of, it fades in.
 */
export function openPicture(el: HTMLElement, from: DOMRect | null) {
  const { backdrop, picture } = partsOf(el);
  const dim = backdrop.animate(dimKeyframes(PICTURE_BACKDROP), {
    duration: FADE_MS,
    easing: 'ease-out',
  });
  const arrival = from
    ? picture.animate(
        [
          { transform: placedAt(from, picture.getBoundingClientRect()) },
          { transform: 'translate(0px, 0px) scale(1)' },
        ],
        springTiming(OPEN_SPRING),
      )
    : picture.animate([{ opacity: 0 }, { opacity: 1 }], FADE_MS);

  const controls = animateControls(backdrop, 1, { from: 0 });
  return { dim, finished: allFinished([dim, arrival, ...controls]) };
}

/**
 * Shrinks the picture into `to`, from wherever an open cut short or a swipe has
 * left it. Without a place to shrink into, it fades out.
 */
export function closePicture(el: HTMLElement, to: DOMRect | null) {
  const { backdrop, stage, picture } = partsOf(el);
  const controls = animateControls(backdrop, 0);

  // Everything is read as it is drawn before what put it there is taken off.
  const dimFrom = drawnDimKeyframe(backdrop);
  const drawn = picture.getBoundingClientRect();
  const opacity = Number(getComputedStyle(picture).opacity);
  for (const part of [backdrop, picture]) {
    part.getAnimations().forEach((animation) => animation.cancel());
  }
  stage.style.transition = 'none';
  stage.style.transform = 'none';
  const from = placedAt(drawn, picture.getBoundingClientRect());

  const departure = to
    ? [
        { transform: from, opacity },
        {
          transform: placedAt(to, picture.getBoundingClientRect()),
          opacity: 1,
        },
      ]
    : [
        { transform: from, opacity },
        { transform: from, opacity: 0 },
      ];

  return allFinished([
    ...controls,
    backdrop.animate(
      [dimFrom, backdropDimAt(0, PICTURE_BACKDROP)],
      CLOSE_TIMING,
    ),
    picture.animate(departure, CLOSE_TIMING),
  ]);
}
