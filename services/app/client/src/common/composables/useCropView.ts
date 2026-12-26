import { computed, ref, shallowRef } from 'vue';
import { useRafFn } from '@vueuse/core';
import { clamp } from '@/common/utils/clamp';
import {
  CENTER,
  nearestCovering,
  resisted,
  turned,
  unresisted,
  WHOLE_PICTURE,
  zoomAround,
  type CropFrame,
  type CropView,
  type Point,
} from '@/common/utils/cropView';
import { TOUCH_SLOP, VelocityTracker } from '@/common/utils/gesture';
import { prefersReducedMotion } from '@/common/utils/motion';
import { Spring, type SpringConfig } from '@/common/utils/spring';

/** Neither overshoots: past its edge the picture would leave the circle empty. */
const GLIDE: SpringConfig = { response: 0.45, dampingRatio: 1 };
const FOLLOW: SpringConfig = { response: 0.25, dampingRatio: 1 };

/** Too little to see, in diameters of the circle and in degrees. */
const REST_DISTANCE = 0.0005;
const REST_ANGLE = 0.05;

/** How long a thrown picture keeps its speed, in ms, if nothing stops it. */
const THROW_MS = 160;

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_REACH = 24;
const DOUBLE_TAP_ZOOM = 2.5;

/** A wheel turns by lines in some browsers, and a trackpad's pinch comes as tiny turns. */
const WHEEL_LINE_PX = 16;
const WHEEL_ZOOM_RATE = 0.002;
const PINCH_ZOOM_RATE = 0.01;

const KEY_STEP = 0.04;
const KEY_ZOOM_FACTOR = 1.2;
const KEY_DIRECTIONS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

interface CropViewOptions {
  frame: CropFrame;
  maxZoom: number;
  /** The circle, which the pointers are measured against. */
  circle: () => HTMLElement | null;
}

/** The fingers on the picture as one gesture: where they are and how far apart. */
interface Grip {
  center: Point;
  spread: number;
}

/**
 * Moves, zooms and turns a picture under a round crop, by dragging and
 * throwing it, pinching, the wheel, a double tap or the keyboard. The picture
 * turns with its offsets, so everything here is measured along its own edges
 * and a turn changes nothing but the angle.
 */
export function useCropView({ frame, maxZoom, circle }: CropViewOptions) {
  /** As drawn right now, on its way or pulled past an edge included. */
  const view = shallowRef<CropView>(WHOLE_PICTURE);
  /** Where it comes to rest, always covering the circle. */
  const target = shallowRef<CropView>(WHOLE_PICTURE);
  const quarterTurns = ref(0);
  /** As drawn, in degrees. */
  const angle = ref(0);
  const isHeld = ref(false);

  const springs = {
    x: new Spring(GLIDE, REST_DISTANCE),
    y: new Spring(GLIDE, REST_DISTANCE),
    zoom: new Spring(GLIDE, REST_DISTANCE),
  };
  const spin = new Spring(GLIDE, REST_ANGLE);

  const { pause, resume, isActive } = useRafFn(
    ({ timestamp }) => {
      const [x, xMoves] = springs.x.settle(timestamp);
      const [y, yMoves] = springs.y.settle(timestamp);
      const [zoom, zoomMoves] = springs.zoom.settle(timestamp);
      const [degrees, spins] = spin.settle(timestamp);
      if (!isHeld.value) view.value = { x, y, zoom };
      angle.value = degrees;
      if (!xMoves && !yMoves && !zoomMoves && !spins) pause();
    },
    { immediate: false },
  );

  const covering = (next: CropView, focus?: Point) =>
    nearestCovering(next, frame, maxZoom, focus);

  function jumpTo(next: CropView) {
    view.value = next;
    springs.x.jump(next.x);
    springs.y.jump(next.y);
    springs.zoom.jump(next.zoom);
  }
  jumpTo(view.value);

  /** Heads for `next` from wherever the picture is, keeping its momentum. */
  function follow(next: CropView) {
    target.value = next;
    if (prefersReducedMotion()) return jumpTo(next);
    const now = performance.now();
    springs.x.retarget(next.x, now, FOLLOW);
    springs.y.retarget(next.y, now, FOLLOW);
    springs.zoom.retarget(next.zoom, now, FOLLOW);
    resume();
  }

  /** Lets go of the picture at `velocity`, in diameters per ms. */
  function release(focus: Point, velocity: Point) {
    const from = view.value;
    const next = covering(
      {
        ...from,
        x: from.x + velocity.x * THROW_MS,
        y: from.y + velocity.y * THROW_MS,
      },
      focus,
    );
    target.value = next;
    if (prefersReducedMotion()) return jumpTo(next);

    const now = performance.now();
    // A spring set off faster than this swings past its target.
    const stiffness = (2 * Math.PI) / GLIDE.response;
    const launch = (spring: Spring, at: number, to: number, speed: number) => {
      const limit = stiffness * Math.abs(to - at);
      spring.launch(at, clamp(speed * 1000, -limit, limit), to, now, GLIDE);
    };
    launch(springs.x, from.x, next.x, velocity.x);
    launch(springs.y, from.y, next.y, velocity.y);
    launch(springs.zoom, from.zoom, next.zoom, 0);
    resume();
  }

  function zoomTo(zoom: number, focus: Point = CENTER) {
    const next = clamp(zoom, 1, maxZoom);
    follow(covering(zoomAround(target.value, next, focus)));
  }

  function turn() {
    quarterTurns.value += 1;
    const degrees = quarterTurns.value * 90;
    if (prefersReducedMotion()) {
      spin.jump(degrees);
      angle.value = degrees;
      return;
    }
    spin.retarget(degrees, performance.now());
    resume();
  }

  // Pointers ---------------------------------------------------------------

  const pointers = new Map<number, Point>();
  const speed = { x: new VelocityTracker(), y: new VelocityTracker() };
  let bounds = new DOMRect();
  let origin: Grip & { view: CropView } = {
    center: CENTER,
    spread: 0,
    view: WHOLE_PICTURE,
  };
  let grip: Grip = origin;
  /** How far the press has wandered, in px, which tells a tap from a drag. */
  let press = { x: 0, y: 0, wandered: 0, time: 0 };
  let lastTap: { x: number; y: number; time: number } | null = null;

  function measureCircle() {
    bounds = circle()?.getBoundingClientRect() ?? bounds;
  }

  /** A place on the screen, from the circle's centre along the picture's edges. */
  function locate({ clientX, clientY }: MouseEvent): Point {
    const diameter = bounds.width || 1;
    return turned(
      {
        x: (clientX - bounds.left - bounds.width / 2) / diameter,
        y: (clientY - bounds.top - bounds.height / 2) / diameter,
      },
      -quarterTurns.value,
    );
  }

  function readGrip(): Grip {
    const [first = CENTER, second] = pointers.values();
    if (!second) return { center: first, spread: 0 };
    return {
      center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      spread: Math.hypot(second.x - first.x, second.y - first.y),
    };
  }

  /** Starts the gesture over from what is on screen, as a finger joins or leaves. */
  function regrip() {
    grip = readGrip();
    origin = { ...grip, view: unresisted(view.value, frame, maxZoom) };
    speed.x.reset();
    speed.y.reset();
  }

  function onPointerdown(event: PointerEvent) {
    if (event.button !== 0 || pointers.size === 2) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

    measureCircle();
    if (pointers.size === 0) {
      press = {
        x: event.clientX,
        y: event.clientY,
        wandered: 0,
        time: event.timeStamp,
      };
    } else {
      press.wandered = Infinity;
    }
    pointers.set(event.pointerId, locate(event));
    isHeld.value = true;
    jumpTo(view.value);
    regrip();
  }

  function onPointermove(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, locate(event));
    press.wandered = Math.max(
      press.wandered,
      Math.hypot(event.clientX - press.x, event.clientY - press.y),
    );

    grip = readGrip();
    speed.x.record(event.timeStamp, grip.center.x * bounds.width);
    speed.y.record(event.timeStamp, grip.center.y * bounds.width);

    const zoom =
      origin.spread > 0
        ? origin.view.zoom * (grip.spread / origin.spread)
        : origin.view.zoom;
    const pinched = zoomAround(origin.view, zoom, origin.center);
    const asked = {
      x: pinched.x + grip.center.x - origin.center.x,
      y: pinched.y + grip.center.y - origin.center.y,
      zoom,
    };
    jumpTo(resisted(asked, frame, maxZoom, grip.center));
    target.value = covering(view.value, grip.center);
  }

  function onPointerup(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size > 0) return regrip();

    isHeld.value = false;
    const perPx = 1 / (bounds.width || 1);
    release(grip.center, {
      x: speed.x.velocity(event.timeStamp) * perPx,
      y: speed.y.velocity(event.timeStamp) * perPx,
    });
    if (event.type === 'pointerup') endTap(event);
  }

  function endTap(event: PointerEvent) {
    const tapped =
      press.wandered < TOUCH_SLOP &&
      event.timeStamp - press.time < DOUBLE_TAP_MS;
    if (!tapped) {
      lastTap = null;
      return;
    }

    const isSecond =
      lastTap !== null &&
      event.timeStamp - lastTap.time < DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <
        DOUBLE_TAP_REACH;
    lastTap = isSecond
      ? null
      : { x: event.clientX, y: event.clientY, time: event.timeStamp };
    if (!isSecond) return;

    const isZoomedIn = target.value.zoom > 1 + REST_DISTANCE;
    zoomTo(isZoomedIn ? 1 : DOUBLE_TAP_ZOOM, locate(event));
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    if (isHeld.value) return;
    measureCircle();
    const turnedBy =
      event.deltaY *
      (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1);
    // Browsers report a pinch on a trackpad as a wheel with Ctrl held.
    const rate = event.ctrlKey ? PINCH_ZOOM_RATE : WHEEL_ZOOM_RATE;
    zoomTo(target.value.zoom * Math.exp(-turnedBy * rate), locate(event));
  }

  function onKeydown(event: KeyboardEvent) {
    const direction = KEY_DIRECTIONS[event.key];
    if (direction) {
      const step = turned(direction, -quarterTurns.value);
      const { x, y, zoom } = target.value;
      follow(
        covering({ x: x + step.x * KEY_STEP, y: y + step.y * KEY_STEP, zoom }),
      );
    } else if (event.key === '+' || event.key === '=') {
      zoomTo(target.value.zoom * KEY_ZOOM_FACTOR);
    } else if (event.key === '-') {
      zoomTo(target.value.zoom / KEY_ZOOM_FACTOR);
    } else {
      return;
    }
    event.preventDefault();
  }

  return {
    view,
    target,
    quarterTurns,
    angle,
    /** Held or still on its way. */
    isMoving: computed(() => isHeld.value || isActive.value),
    zoomTo,
    turn,
    handlers: {
      pointerdown: onPointerdown,
      pointermove: onPointermove,
      pointerup: onPointerup,
      pointercancel: onPointerup,
      wheel: onWheel,
      keydown: onKeydown,
    },
  };
}
