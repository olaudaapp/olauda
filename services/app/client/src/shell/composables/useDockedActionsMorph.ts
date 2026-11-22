import { onScopeDispose, watch, type ShallowRef } from 'vue';
import { usePreferredReducedMotion } from '@vueuse/core';
import { Spring, type SpringConfig } from '@/common/utils/spring';
import {
  boxesMatch,
  pairDockedActions,
  type DockBox,
  type DockedAction,
} from '@/shell/utils/dockedActions';

/**
 * An action changing shape into the next one. Looser than the tab bar's
 * morph, so the glass overshoots and settles back like something elastic.
 */
const RESHAPE: SpringConfig = { response: 0.5, dampingRatio: 0.68 };
/**
 * How much thinner the glass draws per px/s it widens at, and how much
 * thicker as it narrows, as if it kept its volume while it stretches.
 */
const SQUASH_PER_SPEED = 0.00025;
/** The most the glass gives way to its own speed, as a share of its height. */
const SQUASH_LIMIT = 0.12;
/** Fading in, about as quick as a menu opening. */
const FADE_IN: SpringConfig = { response: 0.3, dampingRatio: 1 };
/** Fading out, quicker than in, as a menu closes. */
const FADE_OUT: SpringConfig = { response: 0.2, dampingRatio: 1 };
/** A tenth of a pixel; shapes are measured in px. */
const SHAPE_REST = 0.1;
const FADE_REST = 0.005;
/** How far an action has shrunk once it has faded out entirely. */
const FADED_SCALE = 0.9;
/** How blurred an action's content is once it has faded out entirely, in px. */
const FADED_BLUR = 6;
/** The refraction comes back once the action is itself again, in ms. */
const REFRACTION_FADE = 200;

const SIDES = ['right', 'bottom', 'width', 'height'] as const;

/** Content an action showed, fading in or out over its glass. */
interface Layer {
  el: HTMLElement;
  look: string;
  /** The height of the action it was taken from: content scales with the glass. */
  height: number;
  presence: Spring;
}

/**
 * Stands in for an action on its way: a copy of its glass, without the
 * refraction, which only fits one size, and the content of every action it
 * has been on the way. The action itself stays hidden beneath until it lands.
 */
interface Ghost {
  el: HTMLElement;
  /** The glass layer that reads the page behind it; it fades on its own. */
  surface: HTMLElement | null;
  layers: Layer[];
  shape: Record<keyof DockBox, Spring>;
  presence: Spring;
  look: string;
  /** The action it is on its way to; none while it leaves. */
  target: HTMLButtonElement | null;
}

interface Departure extends DockedAction {
  button: HTMLButtonElement | null;
  ghost: Ghost | null;
}

interface Arrival extends DockedAction {
  button: HTMLButtonElement;
}

const px = (value: number) => `${value}px`;
const mix = (from: number, to: number, progress: number) =>
  from + (to - from) * progress;

/** Fades `el` to `shown`, blurring it as it goes; drops the filter at either end. */
function fade(el: HTMLElement, shown: number) {
  el.style.opacity = `${shown}`;
  if (shown <= 0 || shown >= 1) el.style.removeProperty('filter');
  else el.style.filter = `blur(${(1 - shown) * FADED_BLUR}px)`;
}

function boxInFrame(frame: DOMRect, el: HTMLElement): DockBox {
  const rect = el.getBoundingClientRect();
  return {
    right: frame.right - rect.right,
    bottom: frame.bottom - rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

function boxInDock(dock: HTMLElement, el: HTMLElement): DockBox {
  return boxInFrame(dock.getBoundingClientRect(), el);
}

function glassOf(button: HTMLElement) {
  return button.querySelector<HTMLElement>(':scope > [data-glass]');
}

/** What an action shows: its icons' drawing and its text, at any size. */
function lookOf(button: HTMLElement) {
  const icons = Array.from(button.querySelectorAll('svg'))
    .filter((svg) => !svg.closest('[data-glass]'))
    .map((svg) => svg.innerHTML);
  return [...icons, button.textContent?.trim() ?? ''].join('\n');
}

/**
 * Carries the page actions docked beside the tab bar from one page's to the
 * next's, instead of letting each page's pop in on its own: an action that
 * stays the same stays put, one that turns into another changes shape while
 * its content crossfades through a blur, and whatever has no counterpart
 * fades, blurs and shrinks in or out like a menu. Copies do the moving, so
 * the pages' own buttons never get styles that would cut their glass off
 * from the page behind it.
 */
export function useDockedActionsMorph(
  dockTarget: Readonly<ShallowRef<HTMLElement | null>>,
  /** Runs after each time the actions are drawn, so the dock can follow them. */
  onPaint: () => void,
) {
  const reducedMotion = usePreferredReducedMotion();
  /** The actions docked when last looked at. */
  const known = new Map<HTMLButtonElement, DockedAction>();
  const ghosts = new Set<Ghost>();
  let frameId = 0;

  const mutations = new MutationObserver(review);
  const resizes = new ResizeObserver(review);

  watch(
    dockTarget,
    (dock, _, onCleanup) => {
      if (!dock) return;
      mutations.observe(dock, { childList: true, subtree: true });
      resizes.observe(dock);
      review();
      onCleanup(() => {
        mutations.disconnect();
        resizes.disconnect();
        for (const ghost of ghosts) removeGhost(ghost);
        known.clear();
      });
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    cancelAnimationFrame(frameId);
    mutations.disconnect();
    resizes.disconnect();
    for (const ghost of ghosts) removeGhost(ghost);
  });

  function ghostOf(button: HTMLButtonElement) {
    for (const ghost of ghosts) if (ghost.target === button) return ghost;
    return null;
  }

  function currentBox(ghost: Ghost, time: number): DockBox {
    const box = {} as DockBox;
    for (const side of SIDES) [box[side]] = ghost.shape[side].sample(time);
    return box;
  }

  /** Compares the dock with how it was last seen and sets off whatever changed. */
  function review() {
    const dock = dockTarget.value;
    if (!dock) return;
    const time = performance.now();
    const buttons = Array.from(dock.querySelectorAll('button'));

    if (reducedMotion.value === 'reduce') {
      for (const ghost of ghosts) removeGhost(ghost);
      known.clear();
      for (const button of buttons) {
        known.set(button, {
          box: boxInDock(dock, button),
          look: lookOf(button),
        });
      }
      onPaint();
      return;
    }

    const departures: Departure[] = [];
    for (const [button, action] of known) {
      if (dock.contains(button)) continue;
      known.delete(button);
      const ghost = ghostOf(button);
      departures.push(
        ghost
          ? {
              button: null,
              ghost,
              box: currentBox(ghost, time),
              look: ghost.look,
            }
          : { button, ghost: null, ...action },
      );
    }
    // An action on its way out comes back for a twin arriving in time.
    for (const ghost of ghosts) {
      if (ghost.target) continue;
      departures.push({
        button: null,
        ghost,
        box: currentBox(ghost, time),
        look: ghost.look,
      });
    }

    const arrivals: Arrival[] = [];
    for (const button of buttons) {
      const action = { box: boxInDock(dock, button), look: lookOf(button) };
      const before = known.get(button);
      if (!before) {
        arrivals.push({ button, ...action });
      } else if (!ghostOf(button) && !boxesMatch(before.box, action.box)) {
        // Moved or resized in place, as the dock's size follows the bar's.
        reshape(
          { button, ghost: null, ...before },
          { button, ...action },
          time,
        );
      }
      known.set(button, action);
    }

    const { pairs, leaving, entering } = pairDockedActions(
      departures,
      arrivals,
    );
    for (const [from, to] of pairs) reshape(from, to, time);
    for (const from of leaving) leave(from, time);
    for (const to of entering) enter(to, time);
    // Before the page paints, which may come before the next frame does.
    retargetGhosts(dock, time);
    for (const ghost of ghosts) paint(ghost, time);
    onPaint();
  }

  function reshape(from: Departure, to: Arrival, time: number) {
    if (!from.ghost && from.look === to.look && boxesMatch(from.box, to.box)) {
      return;
    }
    let ghost = from.ghost;
    if (!ghost) {
      ghost = createGhost(from.box, to.button, time);
      // The same content only changes size with the glass around it.
      const source = from.look === to.look ? to : from;
      if (source.button) {
        addLayer(ghost, source.button, source.look, source.box.height, 1, time);
      }
    }
    approach(ghost, to, time);
  }

  // An action entering or leaving on its own fades as a whole, content and
  // glass alike; only one that stays crossfades its content.
  function enter(to: Arrival, time: number) {
    const ghost = createGhost(to.box, to.button, time);
    ghost.presence.jump(0);
    addLayer(ghost, to.button, to.look, to.box.height, 1, time);
    approach(ghost, to, time);
  }

  function leave(from: Departure, time: number) {
    let ghost = from.ghost;
    if (!ghost) {
      if (!from.button) return;
      ghost = createGhost(from.box, from.button, time);
      addLayer(ghost, from.button, from.look, from.box.height, 1, time);
    }
    ghost.target = null;
    ghost.presence.retarget(0, time, FADE_OUT);
    schedule();
  }

  /** Sends `ghost` on to `to`, crossfading to its content unless it shows it already. */
  function approach(ghost: Ghost, to: Arrival, time: number) {
    ghost.target = to.button;
    ghost.look = to.look;
    to.button.style.opacity = '0';
    ghost.presence.retarget(1, time, FADE_IN);

    const twin =
      ghost.layers.find((layer) => layer.look === to.look) ??
      addLayer(ghost, to.button, to.look, to.box.height, 0, time);
    for (const layer of ghost.layers) {
      if (layer === twin) layer.presence.retarget(1, time, FADE_IN);
      else layer.presence.retarget(0, time, FADE_OUT);
    }
    schedule();
  }

  function createGhost(box: DockBox, source: HTMLButtonElement, time: number) {
    const el = document.createElement('div');
    el.className = 'pointer-events-none absolute';
    el.setAttribute('aria-hidden', 'true');

    const glass = glassOf(source)?.cloneNode(true) as HTMLElement | undefined;
    glass?.querySelector('[data-glass-refraction]')?.remove();
    if (glass) el.append(glass);

    const shape = {} as Record<keyof DockBox, Spring>;
    for (const side of SIDES) {
      shape[side] = new Spring(RESHAPE, SHAPE_REST);
      shape[side].launch(box[side], 0, box[side], time);
    }
    const presence = new Spring(FADE_IN, FADE_REST);
    presence.jump(1);

    const ghost: Ghost = {
      el,
      surface:
        glass?.querySelector<HTMLElement>('[data-glass-surface]') ?? null,
      layers: [],
      shape,
      presence,
      look: '',
      target: null,
    };
    ghosts.add(ghost);
    dockTarget.value?.append(el);
    return ghost;
  }

  function addLayer(
    ghost: Ghost,
    button: HTMLButtonElement,
    look: string,
    height: number,
    shown: number,
    time: number,
  ) {
    const el = document.createElement('div');
    el.className = button.className;
    for (const node of Array.from(button.childNodes)) {
      if (node instanceof Element && node.matches('[data-glass]')) continue;
      el.append(node.cloneNode(true));
    }
    Object.assign(el.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: '100%',
      height: '100%',
      minWidth: '0',
      minHeight: '0',
    });

    const presence = new Spring(FADE_IN, FADE_REST);
    presence.launch(shown, 0, shown, time);
    const layer: Layer = { el, look, height, presence };
    ghost.layers.push(layer);
    ghost.el.append(el);
    return layer;
  }

  function removeGhost(ghost: Ghost) {
    ghost.target?.style.removeProperty('opacity');
    ghost.el.remove();
    ghosts.delete(ghost);
  }

  /** Hands back to the action itself, whose refraction returns with it. */
  function land(ghost: Ghost) {
    const refraction = ghost.target
      ? glassOf(ghost.target)?.querySelector('[data-glass-refraction]')
      : null;
    removeGhost(ghost);
    refraction?.animate(
      { opacity: [0, 1] },
      { duration: REFRACTION_FADE, easing: 'ease-out' },
    );
  }

  function schedule() {
    frameId ||= requestAnimationFrame(frame);
  }

  function retargetGhosts(dock: HTMLElement, time: number) {
    let frameRect: DOMRect | null = null;
    for (const ghost of ghosts) {
      if (!ghost.target) continue;
      frameRect ??= dock.getBoundingClientRect();
      const box = boxInFrame(frameRect, ghost.target);
      for (const side of SIDES) ghost.shape[side].retarget(box[side], time);
    }
  }

  function frame(time: number) {
    frameId = 0;
    const dock = dockTarget.value;
    if (!dock) return;
    // Batch all target rect reads before writing ghost styles to prevent
    // read-write layout thrashing across multiple morphing actions.
    retargetGhosts(dock, time);
    let moving = false;
    for (const ghost of ghosts) moving = paint(ghost, time) || moving;
    onPaint();
    if (moving) schedule();
  }

  /**
   * Lets something else carry `button` off, such as the tab bar growing out
   * of it, so it leaves the dock without fading out on its own.
   */
  function release(button: HTMLButtonElement) {
    known.delete(button);
    const ghost = ghostOf(button);
    if (ghost) removeGhost(ghost);
  }

  /**
   * Keeps an arriving `button` out of sight for something else to bring in,
   * such as the tab bar collapsing into it, until the returned function shows
   * it where it then stands.
   */
  function holdBack(button: HTMLButtonElement) {
    const remember = () => {
      const dock = dockTarget.value;
      if (!dock?.contains(button)) return;
      known.set(button, { box: boxInDock(dock, button), look: lookOf(button) });
    };
    remember();
    button.style.opacity = '0';
    return () => {
      button.style.removeProperty('opacity');
      remember();
    };
  }

  /** Draws `ghost` at `time`; false once it has landed or left. */
  function paint(ghost: Ghost, time: number) {
    let moving = false;
    const box = {} as DockBox;
    for (const side of SIDES) {
      const [value, changing] = ghost.shape[side].settle(time);
      box[side] = value;
      moving ||= changing;
    }
    const [presence, fading] = ghost.presence.settle(time);
    moving ||= fading;

    const [, widening] = ghost.shape.width.sample(time);
    const squash = Math.max(
      -SQUASH_LIMIT,
      Math.min(SQUASH_LIMIT, widening * SQUASH_PER_SPEED),
    );
    const give = box.height * squash;

    const { style } = ghost.el;
    style.right = px(box.right);
    style.bottom = px(box.bottom + give / 2);
    style.width = px(box.width);
    style.height = px(box.height - give);
    style.scale = `${mix(FADED_SCALE, 1, presence)}`;
    // On the surface and each layer rather than on the ghost: on anything
    // around the surface, opacity or a filter would cut it off from the page
    // behind.
    if (ghost.surface) fade(ghost.surface, presence);

    for (const layer of [...ghost.layers]) {
      const [shown, changing] = layer.presence.settle(time);
      if (!changing && shown === 0) {
        layer.el.remove();
        ghost.layers.splice(ghost.layers.indexOf(layer), 1);
        continue;
      }
      moving ||= changing;
      fade(layer.el, shown * presence);
      layer.el.style.scale = `${layer.height > 0 ? box.height / layer.height : 1}`;
    }

    if (moving) return true;
    if (ghost.target) land(ghost);
    else removeGhost(ghost);
    return false;
  }

  return { release, holdBack };
}
