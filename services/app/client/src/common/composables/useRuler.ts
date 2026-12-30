import {
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
  type ShallowRef,
} from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { clamp } from '@/common/utils/clamp';
import {
  SCROLL_EDGE_STIFFNESS,
  VelocityTracker,
  lockAxis,
  rubberBand,
} from '@/common/utils/gesture';
import { prepareHaptic } from '@/common/utils/haptics';
import { prefersReducedMotion } from '@/common/utils/motion';
import {
  TALL_EVERY,
  TICK_GAP,
  landingTick,
  throwSpring,
} from '@/common/utils/ruler';
import { Spring, type SpringConfig } from '@/common/utils/spring';

/** The way to a tick that was tapped or typed. */
const GLIDE: SpringConfig = { response: 0.5, dampingRatio: 0.86 };
/** Draws the ruler onto a tick close by, with a hint of a click. */
const CLICK: SpringConfig = { response: 0.26, dampingRatio: 0.62 };
const CLICK_REACH = TICK_GAP * 1.25;
const RAISE: SpringConfig = { response: 0.32, dampingRatio: 0.72 };
const GROW: SpringConfig = { response: 0.5, dampingRatio: 0.66 };

/** The ruler grows once the form around it has arrived, from the needle outwards. */
const GROW_AFTER_MS = 80;
const GROW_MS_PER_PX = 0.9;
/** By when all of it has, however wide it is. */
const GROWN_AFTER_MS = 1800;

/** How far the ruler can be pulled past its ends, in px. */
const GIVE = 48;
/** Slower than this, in px/s, a ruler looks at rest. */
const CATCH_SPEED = 60;
/** How far a mouse moves before it pulls instead of clicking, in px. */
const MOUSE_SLOP = 2;
/** How long a trackpad is quiet before its swipe is over, in ms. */
const SWIPE_END_MS = 90;

/** The ruler as it is at one instant. */
export interface RulerFrame {
  /** How much of it has passed the needle, in px. */
  offset: number;
  /** In px/ms, without a direction. */
  speed: number;
  /** How far the wave around the needle is up, from 0, at rest, to 1, in hand. */
  raised: number;
  /** How much of its height is there, `distance` px from the needle. */
  grown: (distance: number) => number;
  /** A hand is moving it. */
  isHeld: boolean;
  /** Or did, until it let go. */
  isByHand: boolean;
  now: number;
}

interface RulerOptions {
  /** The part that is pulled, with the needle `needleX` px from its left. */
  el: Readonly<ShallowRef<HTMLElement | null>>;
  needleX: number;
  /** How far down numbers stand on it, in px. */
  numbersHeight: number;
  lastTick: Readonly<Ref<number>>;
  /** The chosen tick. A new one of its own is only known once the ruler heads for it. */
  tick: Ref<number>;
  draw: (frame: RulerFrame) => void;
}

const full = () => 1;

/**
 * Moves a ruler under its needle: pulled by a finger, a mouse or a trackpad,
 * thrown, tapped, or sent to a tick chosen elsewhere. Every motion starts out
 * from the place and the speed the last one had.
 */
export function useRuler(options: RulerOptions) {
  const { el, needleX, numbersHeight, lastTick, tick, draw } = options;

  const position = new Spring(GLIDE, 0.05);
  const raise = new Spring(RAISE, 0.004);
  const growth = new Spring(GROW, 0.004);
  position.jump(tick.value * TICK_GAP);

  /** Where a hand holds it, and how fast that moves, in px/ms. */
  let pulledTo: number | null = null;
  let pulledSpeed = 0;
  let isByHand = false;
  /** Still on its way from a throw, before a tick draws it in. */
  let isThrown = false;
  let growsUntil = 0;
  let frame = 0;

  function step(now: number) {
    frame = 0;
    const [glided, glideSpeed] = position.sample(now);
    if (isThrown && Math.abs(position.target - glided) < CLICK_REACH) {
      isThrown = false;
      position.launch(glided, glideSpeed, position.target, now, CLICK);
    }
    draw({
      offset: pulledTo ?? glided,
      speed: Math.abs(pulledTo === null ? glideSpeed / 1000 : pulledSpeed),
      raised: raise.sample(now)[0],
      grown:
        now < growsUntil
          ? (distance) => growth.sample(now - distance * GROW_MS_PER_PX)[0]
          : full,
      isHeld: pulledTo !== null,
      isByHand,
      now,
    });

    const isGliding = pulledTo === null && position.settle(now)[1];
    const isRaising = raise.settle(now)[1];
    if (isGliding || isRaising || now < growsUntil) redraw();
  }

  function redraw() {
    frame ||= requestAnimationFrame(() => step(performance.now()));
  }

  function glideTo(target: number, velocity = 0, config = GLIDE) {
    const now = performance.now();
    const from = pulledTo ?? position.sample(now)[0];
    pulledTo = null;
    if (prefersReducedMotion()) position.jump(target * TICK_GAP);
    else position.launch(from, velocity * 1000, target * TICK_GAP, now, config);
    tick.value = target;
    redraw();
  }

  watch(tick, (chosen) => {
    const target = chosen * TICK_GAP;
    if (target === position.target) return;
    isByHand = false;
    isThrown = false;
    if (prefersReducedMotion()) position.jump(target);
    else position.retarget(target, performance.now(), GLIDE);
    redraw();
  });

  /** A press, which may still turn out to be a tap or, by finger, a scroll. */
  let press: {
    pointerId: number;
    x: number;
    y: number;
    isTouch: boolean;
    isPulling: boolean;
    offset: number;
  } | null = null;
  const isPressed = ref(false);
  const isHovered = ref(false);
  const tracker = new VelocityTracker();

  watch([isPressed, isHovered], ([pressed, hovered]) => {
    raise.retarget(pressed ? 1 : hovered ? 0.35 : 0, performance.now());
    redraw();
  });

  function pullTo(offset: number, speed = 0) {
    const end = lastTick.value * TICK_GAP;
    const inside = clamp(offset, 0, end);
    const beyond = rubberBand(offset - inside, GIVE, SCROLL_EDGE_STIFFNESS);
    pulledTo = inside + beyond;
    pulledSpeed = speed;
    isByHand = true;
    isThrown = false;
    redraw();
  }

  /** Lets the ruler run on at `velocity`, in px/ms, to where it comes to rest. */
  function letGo(velocity = 0) {
    press = null;
    isPressed.value = false;
    if (pulledTo === null) return;
    const target = landingTick(pulledTo, velocity, lastTick.value);
    const way = target * TICK_GAP - pulledTo;
    isThrown = way * velocity > 0 && Math.abs(way) > CLICK_REACH;
    glideTo(target, velocity, isThrown ? throwSpring(way, velocity) : CLICK);
  }

  /** Brings what was tapped to the needle. */
  function tapAt(x: number, y: number, isTouch: boolean, offset: number) {
    press = null;
    isPressed.value = false;
    isByHand = true;
    const { left, top } = el.value!.getBoundingClientRect();
    const tapped = (offset + x - left - needleX) / TICK_GAP;
    // A finger covers several ticks, and a number is as wide as three.
    const every = isTouch || y - top < numbersHeight ? TALL_EVERY : 1;
    glideTo(clamp(Math.round(tapped / every) * every, 0, lastTick.value));
  }

  const handlers = {
    pointerdown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return;
      const [offset, speed] = position.sample(performance.now());
      press = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        isTouch: event.pointerType === 'touch',
        isPulling: false,
        offset,
      };
      isPressed.value = true;
      tracker.reset();
      tracker.record(event.timeStamp, event.clientX);
      prepareHaptic('selection');
      // A press stops a ruler on the move, as a hand on a wheel does.
      if (Math.abs(speed) > CATCH_SPEED) pullTo(offset);
    },

    pointermove(event: PointerEvent) {
      if (event.pointerId !== press?.pointerId) return;
      const { clientX, clientY, timeStamp } = event;
      tracker.record(timeStamp, clientX);
      if (!press.isPulling) {
        const dx = clientX - press.x;
        const axis = press.isTouch
          ? lockAxis(dx, clientY - press.y)
          : Math.abs(dx) > MOUSE_SLOP && 'x';
        if (axis === 'y') letGo();
        if (axis !== 'x') return;
        // From here on, so the ruler doesn't jump by what it took to tell.
        press.x = clientX;
        press.isPulling = true;
        el.value?.setPointerCapture(event.pointerId);
      }
      pullTo(press.offset + press.x - clientX, tracker.velocity(timeStamp));
    },

    pointerup(event: PointerEvent) {
      if (event.pointerId !== press?.pointerId) return;
      if (pulledTo !== null) letGo(-tracker.velocity(event.timeStamp));
      else tapAt(event.clientX, event.clientY, press.isTouch, press.offset);
    },

    pointercancel(event: PointerEvent) {
      if (event.pointerId === press?.pointerId) letGo();
    },

    pointerenter(event: PointerEvent) {
      isHovered.value = event.pointerType === 'mouse';
    },

    pointerleave() {
      isHovered.value = false;
    },

    /** Keeps the page from scrolling along with a finger that strays up or down. */
    touchmove(event: TouchEvent) {
      if (press?.isPulling && event.cancelable) event.preventDefault();
    },

    /** Two fingers on a trackpad. Up and down stays with the page. */
    wheel(event: WheelEvent) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      const from = pulledTo ?? position.sample(performance.now())[0];
      pullTo(clamp(from + event.deltaX, 0, lastTick.value * TICK_GAP));
      void endSwipe();
    },
  };
  const endSwipe = useDebounceFn(() => {
    if (!press) letGo();
  }, SWIPE_END_MS);

  onMounted(() => {
    const now = performance.now();
    if (!prefersReducedMotion()) {
      growth.launch(0, 0, 1, now + GROW_AFTER_MS);
      growsUntil = now + GROWN_AFTER_MS;
    }
    step(now);
  });
  onBeforeUnmount(() => cancelAnimationFrame(frame));

  return { handlers, redraw };
}
