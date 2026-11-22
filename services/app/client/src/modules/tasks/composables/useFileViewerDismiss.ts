import { onScopeDispose, ref, type Ref } from 'vue';
import {
  DISMISS_BACKDROP_FADE,
  drawnMatrix,
  FLICK_VELOCITY,
  PULL_AGAINST_RESISTANCE,
  rubberBand,
  SNAP_BACK_MS,
  unRubberBand,
} from '@/common/utils/gesture';
import { haptic, prepareHaptic } from '@/common/utils/haptics';
import { prefersReducedMotion, SETTLE_EASING } from '@/common/utils/motion';
import {
  colorAlpha,
  DIM_ALPHA,
  dimAt,
  TRANSITION_SLACK_MS,
} from '@/modules/tasks/utils/fileViewerMotion';

// Lower than BaseSheet's numbers on purpose: there is nothing to read
// underneath the image, so letting go of it should be easy.
const DISMISS_DISTANCE = 60;
// The shortest flick that still counts as one, rather than as a tap that
// happened to move.
export const FLICK_MIN_DISTANCE = 12;
// How far the image travels sideways before it stops following the finger.
// The number is the share of the viewport width it approaches but never
// reaches, so the pull gets weaker the further out it goes.
const DISMISS_SIDEWAYS = 0.55;
// The distance the backdrop clears over. Spread over more than the dismiss
// distance, otherwise the picture would be left standing on a bare background
// long before the pull counts.
const DISMISS_FADE_DISTANCE = 200;
// How far the image shrinks over a whole screen of drag: a full screen takes
// it to 0.6, which is what makes it read as being pushed away.
const DISMISS_SCALE = 0.4;

interface ViewerDismissOptions {
  viewport: { width: Readonly<Ref<number>>; height: Readonly<Ref<number>> };
  /** The backdrop element whose blur and tint answer the swipe. */
  backdrop: () => HTMLElement | undefined;
}

/**
 * Swipe down to close. The stage carries the whole viewer, so the image is
 * pushed away as one piece and the track keeps the horizontal offset to
 * itself. Styles are written straight to the stage and backdrop so following
 * the finger never re-renders the viewer. It stays where the gesture left it
 * while the close runs, which is what lets the frame fly from there into its
 * tile.
 */
export function useFileViewerDismiss({
  viewport,
  backdrop,
}: ViewerDismissOptions) {
  const stageRef = ref<HTMLElement | null>(null);
  // True from the first movement of a dismiss drag until the stage is back at
  // rest, the return transition included.
  const active = ref(false);

  let offset = 0;
  let sideways = 0;
  // How far the dim had got when a swipe caught the open halfway, 1 being the
  // backdrop at rest. The swipe fades from there instead of from full strength.
  let openDim = 1;
  let returning = false;
  let offsetBase = 0;
  let sidewaysBase = 0;
  let returnTimer: ReturnType<typeof setTimeout> | null = null;
  let onReturnEnd: ((event: TransitionEvent) => void) | null = null;

  const sidewaysLimit = () => viewport.width.value * DISMISS_SIDEWAYS;

  function fadeProgress(pulled: number) {
    return Math.min(Math.max(0, pulled) / DISMISS_FADE_DISTANCE, 1);
  }

  function applyStage(transition: string | null) {
    const stage = stageRef.value;
    if (!stage) return;

    const pulled = Math.max(0, offset);
    const scale =
      pulled && viewport.height.value
        ? 1 - Math.min(pulled / viewport.height.value, 1) * DISMISS_SCALE
        : 1;

    stage.style.willChange = active.value ? 'transform' : '';
    stage.style.transition = transition ?? 'none';
    stage.style.transform =
      offset === 0 && sideways === 0 && scale === 1
        ? ''
        : `translate3d(${sideways}px, ${offset}px, 0px) scale(${scale})`;
  }

  function applyDim(transition: string | null) {
    const el = backdrop();
    if (!el) return;

    if (!active.value && openDim === 1) {
      el.style.transition = '';
      el.style.backgroundColor = '';
      el.style.backdropFilter = '';
      el.style.setProperty('-webkit-backdrop-filter', '');
      return;
    }

    const strength =
      openDim * (1 - fadeProgress(offset) * DISMISS_BACKDROP_FADE);
    const dim = dimAt(strength);
    el.style.transition = transition ?? 'none';
    el.style.backgroundColor = dim.backgroundColor;
    el.style.backdropFilter = dim.backdropFilter;
    el.style.setProperty('-webkit-backdrop-filter', dim.webkitBackdropFilter);
  }

  function clearReturn() {
    if (returnTimer) clearTimeout(returnTimer);
    returnTimer = null;
    if (onReturnEnd) {
      stageRef.value?.removeEventListener('transitionend', onReturnEnd);
      onReturnEnd = null;
    }
  }

  function reset() {
    clearReturn();
    returning = false;
    offset = 0;
    sideways = 0;
    openDim = 1;
    active.value = false;
    applyStage(null);
    applyDim(null);
  }

  function setOpenDim(strength: number) {
    openDim = strength;
  }

  /**
   * Takes over a stage caught on its way back up, reading its drawn transform
   * and dim strength so catching it mid-return never snaps back to rest.
   */
  function grab() {
    if (returning) {
      const matrix = drawnMatrix(stageRef.value);
      sideways = matrix.m41;
      offset = matrix.m42;

      const el = backdrop();
      if (el) {
        const drawnDim =
          colorAlpha(getComputedStyle(el).backgroundColor) / DIM_ALPHA;
        const factor = 1 - fadeProgress(offset) * DISMISS_BACKDROP_FADE;
        if (Number.isFinite(drawnDim) && factor > 0) {
          openDim = Math.min(1, Math.max(0, drawnDim / factor));
        }
      }

      clearReturn();
      returning = false;
      applyStage(null);
      applyDim(null);
    }

    offsetBase = offset;
    sidewaysBase = unRubberBand(sideways, sidewaysLimit());
    prepareHaptic('thresholdActivate');
  }

  function drag(dx: number, dy: number) {
    active.value = true;
    const wasPastDistance = offset > DISMISS_DISTANCE;
    const pulled = offsetBase + dy;
    // A pull upwards has nowhere to go, so it only hints at the movement.
    offset = pulled < 0 ? pulled * PULL_AGAINST_RESISTANCE : pulled;
    const isPastDistance = offset > DISMISS_DISTANCE;
    if (wasPastDistance !== isPastDistance) {
      haptic(isPastDistance ? 'thresholdActivate' : 'thresholdDeactivate');
    }
    // Sideways the image is not going anywhere, so it only leans after the
    // finger, and less the further it already leans.
    sideways = rubberBand(sidewaysBase + dx, sidewaysLimit());

    applyStage(null);
    applyDim(null);
  }

  /** Whether a pull let go of at `velocity` px/ms counts as closing the viewer. */
  function isEnough(velocity: number) {
    return (
      offset > DISMISS_DISTANCE ||
      (velocity > FLICK_VELOCITY && offset > FLICK_MIN_DISTANCE)
    );
  }

  /** The way back when the pull was not enough. */
  function returnToRest() {
    if (!active.value) return;
    if (prefersReducedMotion()) {
      reset();
      return;
    }

    clearReturn();
    returning = true;
    offset = 0;
    sideways = 0;
    // A swipe that caught the open halfway gives the dim back in full.
    openDim = 1;

    applyStage(`transform ${SNAP_BACK_MS}ms ${SETTLE_EASING}`);
    applyDim(
      `background-color ${SNAP_BACK_MS}ms ease, backdrop-filter ${SNAP_BACK_MS}ms ease`,
    );

    const finish = () => {
      if (!returning) return;
      reset();
    };
    const stage = stageRef.value;
    if (stage) {
      onReturnEnd = (event: TransitionEvent) => {
        if (event.target === stage && event.propertyName === 'transform') {
          finish();
        }
      };
      stage.addEventListener('transitionend', onReturnEnd);
    }
    returnTimer = setTimeout(finish, SNAP_BACK_MS + TRANSITION_SLACK_MS);
  }

  onScopeDispose(clearReturn);

  return {
    stageRef,
    active,
    setOpenDim,
    reset,
    grab,
    drag,
    isEnough,
    returnToRest,
  };
}

export type FileViewerDismiss = ReturnType<typeof useFileViewerDismiss>;
