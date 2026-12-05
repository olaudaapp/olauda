import {
  nextTick,
  onBeforeUnmount,
  ref,
  watch,
  type MaybeRefOrGetter,
  type Ref,
  toValue,
} from 'vue';
import { prefersReducedMotion } from '@/common/utils/motion';
import { Spring, type SpringConfig } from '@/common/utils/spring';
import type { SolutionPhase } from './useTaskSolution';

/*
 * Width opens slightly faster than height so the pill unfolds across the row
 * as its body blossoms downward, matching how Apple containers expand from a
 * compact control into a card. Both settle with barely-perceptible organic
 * follow-through rather than a bounce.
 */
const OPEN_WIDTH_SPRING: SpringConfig = { response: 0.44, dampingRatio: 0.9 };
const OPEN_HEIGHT_SPRING: SpringConfig = { response: 0.5, dampingRatio: 0.88 };
const OPEN_RADIUS_SPRING: SpringConfig = { response: 0.44, dampingRatio: 0.92 };
const STREAM_HEIGHT_SPRING: SpringConfig = {
  response: 0.3,
  dampingRatio: 0.96,
};
const CLOSE_SPRING: SpringConfig = { response: 0.36, dampingRatio: 0.95 };

const DIMENSION_REST = 0.25;
const RADIUS_REST = 0.1;
const FALLBACK_CARD_RADIUS_PX = 16;

interface BoxMetrics {
  width: number;
  height: number;
  radius: number;
}

function pillRadius(width: number, height: number): number {
  return Math.min(width, height) / 2;
}

function readCardRadius(el: HTMLElement): number {
  const parsed = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : FALLBACK_CARD_RADIUS_PX;
}

/**
 * Drives the single persistent solution surface from its idle pill button into
 * the loading or solution card (and tracks incremental streaming growth) using
 * closed-form springs outside Vue's reactivity loop.
 *
 * The inner stage is pinned to the host's full width while the shell widens, so
 * lines never re-wrap mid-morph; everything below the card glides down along
 * the same spring curve instead of jumping.
 */
export function useSolutionMorph(options: {
  host: Ref<HTMLElement | null>;
  shell: Ref<HTMLElement | null>;
  stage: Ref<HTMLElement | null>;
  phase: Ref<SolutionPhase>;
  taskId: MaybeRefOrGetter<string>;
}) {
  const isMorphing = ref(false);

  const widthSpring = new Spring(OPEN_WIDTH_SPRING, DIMENSION_REST);
  const heightSpring = new Spring(OPEN_HEIGHT_SPRING, DIMENSION_REST);
  const radiusSpring = new Spring(OPEN_RADIUS_SPRING, RADIUS_REST);

  let frameId = 0;
  let animating = false;
  let widthControlled = false;
  let heightControlled = false;
  let radiusControlled = false;
  let pinnedStageWidth: number | null = null;
  let phaseTaskId = toValue(options.taskId);

  let stageObserver: ResizeObserver | null = null;
  let hostObserver: ResizeObserver | null = null;

  function cancelFrame() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  function applyShellStyles(width: number, height: number, radius: number) {
    const shell = options.shell.value;
    if (!shell) return;
    if (widthControlled) shell.style.width = `${width}px`;
    if (heightControlled) shell.style.height = `${height}px`;
    if (radiusControlled) shell.style.borderRadius = `${radius}px`;
    shell.style.overflow =
      widthControlled || heightControlled || radiusControlled ? 'hidden' : '';
  }

  function pinStageWidth(width: number | null) {
    pinnedStageWidth = width;
    const stage = options.stage.value;
    if (!stage) return;
    stage.style.width = width !== null ? `${width}px` : '';
  }

  function releaseShellStyles() {
    const shell = options.shell.value;
    if (shell) {
      shell.style.width = '';
      shell.style.height = '';
      shell.style.borderRadius = '';
      shell.style.overflow = '';
    }
    pinStageWidth(null);
    widthControlled = false;
    heightControlled = false;
    radiusControlled = false;
    animating = false;
    isMorphing.value = false;
  }

  function snap() {
    cancelFrame();
    releaseShellStyles();
  }

  function step(now: number) {
    frameId = 0;

    let anyMoving = false;
    let w = widthSpring.target;
    let h = heightSpring.target;
    let r = radiusSpring.target;

    if (widthControlled) {
      const [pos, moving] = widthSpring.settle(now);
      w = Math.max(0, pos);
      anyMoving = anyMoving || moving;
      if (!moving) {
        widthControlled = false;
        const shell = options.shell.value;
        if (shell) shell.style.width = '';
        pinStageWidth(null);
      }
    }

    if (radiusControlled) {
      const [pos, moving] = radiusSpring.settle(now);
      r = Math.max(0, pos);
      anyMoving = anyMoving || moving;
      if (!moving) {
        radiusControlled = false;
        const shell = options.shell.value;
        if (shell) shell.style.borderRadius = '';
      }
    }

    if (heightControlled) {
      const [pos, moving] = heightSpring.settle(now);
      h = Math.max(0, pos);
      anyMoving = anyMoving || moving;
    }

    applyShellStyles(w, h, r);

    if (anyMoving) {
      frameId = requestAnimationFrame(step);
      return;
    }

    animating = false;
    // Keep height locked during streaming so the next line wrap glides via the
    // spring instead of snapping for one frame before ResizeObserver fires.
    if (options.phase.value === 'streaming') {
      const shell = options.shell.value;
      if (shell && heightControlled) {
        shell.style.height = `${heightSpring.target}px`;
        shell.style.overflow = 'hidden';
      }
      isMorphing.value = false;
      return;
    }

    releaseShellStyles();
  }

  function schedule() {
    if (animating && frameId) return;
    animating = true;
    isMorphing.value = true;
    if (!frameId) {
      frameId = requestAnimationFrame(step);
    }
  }

  function measureCurrentBox(wasIdle: boolean): BoxMetrics | null {
    const shell = options.shell.value;
    if (!shell) return null;

    const now = performance.now();
    const width = widthControlled
      ? widthSpring.sample(now)[0]
      : shell.offsetWidth;
    const height = heightControlled
      ? heightSpring.sample(now)[0]
      : shell.offsetHeight;
    const radius = radiusControlled
      ? radiusSpring.sample(now)[0]
      : wasIdle
        ? pillRadius(width, height)
        : readCardRadius(shell);

    return { width, height, radius };
  }

  function retargetStageHeight(config: SpringConfig) {
    if (prefersReducedMotion()) return;
    const stage = options.stage.value;
    const shell = options.shell.value;
    if (!stage || !shell || options.phase.value === 'idle') return;

    const targetHeight = stage.offsetHeight;
    if (targetHeight <= 0) return;

    const now = performance.now();
    if (!heightControlled) {
      const currentHeight = shell.offsetHeight;
      if (Math.abs(targetHeight - currentHeight) < DIMENSION_REST) return;
      heightSpring.launch(currentHeight, 0, targetHeight, now, config);
      heightControlled = true;
      shell.style.height = `${currentHeight}px`;
      shell.style.overflow = 'hidden';
      schedule();
      return;
    }

    if (Math.abs(targetHeight - heightSpring.target) < DIMENSION_REST) return;
    heightSpring.retarget(targetHeight, now, config);
    schedule();
  }

  function startPhaseMorph(
    prev: SolutionPhase,
    next: SolutionPhase,
    from: BoxMetrics | null,
  ) {
    if (prefersReducedMotion() || !from) {
      snap();
      return;
    }

    const host = options.host.value;
    const shell = options.shell.value;
    if (!host || !shell) return;

    const now = performance.now();

    // Opening from idle pill -> loading or solution card
    if (prev === 'idle' && next !== 'idle') {
      const stage = options.stage.value;
      if (!stage) return;

      const fullWidth = host.clientWidth;
      pinStageWidth(fullWidth);

      // Clear any stale inline radius before reading the card's CSS radius.
      shell.style.borderRadius = '';
      const targetRadius = readCardRadius(shell);
      const targetHeight = stage.offsetHeight;

      const widthDiffers = Math.abs(fullWidth - from.width) >= DIMENSION_REST;
      if (widthDiffers) {
        widthSpring.launch(from.width, 0, fullWidth, now, OPEN_WIDTH_SPRING);
        widthControlled = true;
      } else {
        widthControlled = false;
        pinStageWidth(null);
      }

      heightSpring.launch(
        from.height,
        0,
        targetHeight,
        now,
        OPEN_HEIGHT_SPRING,
      );
      heightControlled = true;

      if (Math.abs(targetRadius - from.radius) >= RADIUS_REST) {
        radiusSpring.launch(
          from.radius,
          0,
          targetRadius,
          now,
          OPEN_RADIUS_SPRING,
        );
        radiusControlled = true;
      } else {
        radiusControlled = false;
      }

      applyShellStyles(from.width, from.height, from.radius);
      schedule();
      return;
    }

    // Rolling back from loading -> idle on the same task (e.g. request error)
    if (prev !== 'idle' && next === 'idle') {
      cancelFrame();
      shell.style.width = '';
      shell.style.height = '';
      shell.style.borderRadius = '';
      shell.style.overflow = '';

      const targetWidth = shell.offsetWidth;
      const targetHeight = shell.offsetHeight;
      const targetRadius = pillRadius(targetWidth, targetHeight);

      widthSpring.launch(from.width, 0, targetWidth, now, CLOSE_SPRING);
      heightSpring.launch(from.height, 0, targetHeight, now, CLOSE_SPRING);
      radiusSpring.launch(from.radius, 0, targetRadius, now, CLOSE_SPRING);
      widthControlled = true;
      heightControlled = true;
      radiusControlled = true;

      applyShellStyles(from.width, from.height, from.radius);
      schedule();
      return;
    }

    // Transitioning between active card states (loading -> streaming / revealed,
    // or streaming -> revealed when the footer notice joins)
    const config =
      next === 'streaming' ? STREAM_HEIGHT_SPRING : OPEN_HEIGHT_SPRING;
    const stage = options.stage.value;
    if (!stage) return;

    const targetHeight = stage.offsetHeight;
    if (heightControlled) {
      heightSpring.retarget(targetHeight, now, config);
      schedule();
    } else if (Math.abs(targetHeight - from.height) >= DIMENSION_REST) {
      heightSpring.launch(from.height, 0, targetHeight, now, config);
      heightControlled = true;
      applyShellStyles(from.width, from.height, from.radius);
      schedule();
    } else if (next === 'streaming') {
      // Lock the resting height during streaming even when the first line
      // matches the loading block's height, so subsequent line wraps spring.
      heightSpring.jump(targetHeight);
      heightControlled = true;
      applyShellStyles(from.width, targetHeight, from.radius);
    } else if (next === 'revealed' && !animating) {
      releaseShellStyles();
    }
  }

  // Captures geometry right before Vue patches the DOM so no un-morphed frame
  // can ever paint between phases.
  watch(
    options.phase,
    (next, prev) => {
      if (!prev || next === prev) return;

      const currentTaskId = toValue(options.taskId);
      if (currentTaskId !== phaseTaskId) {
        phaseTaskId = currentTaskId;
        if (next === 'idle') {
          snap();
          return;
        }
      }

      const from = measureCurrentBox(prev === 'idle');
      void nextTick(() => {
        if (options.phase.value !== next) return;
        startPhaseMorph(prev, next, from);
      });
    },
    { flush: 'pre' },
  );

  watch(
    () => toValue(options.taskId),
    (nextTaskId) => {
      if (nextTaskId === phaseTaskId) return;
      if (options.phase.value === 'idle') phaseTaskId = nextTaskId;
      snap();
    },
    { flush: 'sync' },
  );

  // Observes incremental height changes inside the active stage (streaming
  // line wraps, new blocks, table rows, or the completion notice).
  watch(
    options.stage,
    (stage) => {
      stageObserver?.disconnect();
      stageObserver = null;
      if (!stage || typeof ResizeObserver === 'undefined') return;

      if (pinnedStageWidth !== null) {
        stage.style.width = `${pinnedStageWidth}px`;
      }

      stageObserver = new ResizeObserver(() => {
        if (options.phase.value === 'idle') return;
        const config =
          options.phase.value === 'streaming'
            ? STREAM_HEIGHT_SPRING
            : OPEN_HEIGHT_SPRING;
        retargetStageHeight(config);
      });
      stageObserver.observe(stage);
    },
    { flush: 'post' },
  );

  // Keeps an in-flight width morph aligned if the viewport resizes mid-flight.
  watch(
    options.host,
    (host) => {
      hostObserver?.disconnect();
      hostObserver = null;
      if (!host || typeof ResizeObserver === 'undefined') return;

      hostObserver = new ResizeObserver(() => {
        if (!widthControlled || options.phase.value === 'idle') return;
        const fullWidth = host.clientWidth;
        if (fullWidth <= 0) return;
        pinStageWidth(fullWidth);
        widthSpring.retarget(fullWidth, performance.now(), OPEN_WIDTH_SPRING);
        schedule();
      });
      hostObserver.observe(host);
    },
    { flush: 'post' },
  );

  onBeforeUnmount(() => {
    stageObserver?.disconnect();
    hostObserver?.disconnect();
    cancelFrame();
  });

  return {
    isMorphing,
    snap,
  };
}
