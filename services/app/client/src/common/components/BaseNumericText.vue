<script setup lang="ts">
import { nextTick, shallowRef, triggerRef, watch } from 'vue';
import {
  GLYPH_IN_PLACE,
  GlyphRoll,
  type GlyphPose,
} from '@/common/utils/glyphRoll';
import { clamp } from '@/common/utils/clamp';
import { SETTLE_EASING, prefersReducedMotion } from '@/common/utils/motion';
import {
  numericTrend,
  splitNumericText,
  type NumericTextPart,
} from '@/common/utils/numericText';
import { springTiming, type SpringConfig } from '@/common/utils/spring';

/**
 * A text whose numbers roll to their new value: up when they grow, down when
 * they shrink. Only the digits that change move, and a change in the middle of
 * another carries on from where the digits are.
 */
const props = defineProps<{
  value: string | number;
}>();

/** Quick enough to read the new number at once, with a hint of give at the end. */
const ROLL_IN: SpringConfig = { response: 0.36, dampingRatio: 0.8 };
/** The old number clears out ahead of the new one, and without swinging back. */
const ROLL_OUT: SpringConfig = { response: 0.3, dampingRatio: 1 };
const RESIZE: SpringConfig = { response: 0.34, dampingRatio: 1 };

/**
 * Changes further apart than this roll all the way. Closer together, as with a
 * key held down, each covers less, so the number stays readable throughout.
 */
const UNHURRIED_MS = 180;
const MIN_PACE = 0.3;

/** Each further digit of a number follows a little later, from the ones up. */
const FOLLOW_MS = 24;

// Safari before 17.2 cannot play a sampled spring.
const SUPPORTS_LINEAR_EASING = CSS.supports(
  'animation-timing-function',
  'linear(0, 1)',
);

/** Far and small enough at the ends that the old and the new digit never overlap. */
const TRAVEL_EM = 0.7;
const GONE_SCALE = 0.55;
const GONE_BLUR_EM = 0.08;

interface Glyph {
  id: number;
  text: string;
  roll: GlyphRoll;
  el: HTMLElement | null;
  animation?: Animation;
}

/** A place in the text, with the glyph that stands there and those on their way out. */
interface Cell extends Omit<NumericTextPart, 'text'> {
  /** Null while the place itself is closing. */
  current: Glyph | null;
  glyphs: Glyph[];
  el: HTMLElement | null;
  resize?: Animation;
}

let glyphCount = 0;

const createGlyph = (text: string, pose: GlyphPose): Glyph => ({
  id: glyphCount++,
  text,
  roll: new GlyphRoll(pose, ROLL_IN),
  el: null,
});

const createCell = ({ text: _, ...place }: NumericTextPart): Cell => ({
  ...place,
  current: null,
  glyphs: [],
  el: null,
});

function restingCell(part: NumericTextPart): Cell {
  const glyph = createGlyph(part.text, GLYPH_IN_PLACE);
  return { ...createCell(part), current: glyph, glyphs: [glyph] };
}

const cells = shallowRef(
  splitNumericText(String(props.value)).map(restingCell),
);

const frameOf = ({ offset, presence }: GlyphPose): Keyframe => ({
  transform: `translateY(${offset * TRAVEL_EM}em) scale(${GONE_SCALE + (1 - GONE_SCALE) * presence})`,
  filter: `blur(${(1 - presence) * GONE_BLUR_EM}em)`,
  opacity: presence,
});

/**
 * Plays from `start` on the performance clock rather than from the next frame,
 * so what is on screen matches what `GlyphRoll` knows. Nothing stays on the
 * element once it is done.
 */
function play(
  el: HTMLElement,
  frames: Keyframe[],
  timing: ReturnType<typeof springTiming>,
  start: number,
  done?: () => void,
) {
  const animation = el.animate(frames, {
    duration: timing.duration,
    easing: SUPPORTS_LINEAR_EASING ? timing.easing : SETTLE_EASING,
    fill: 'both',
  });
  animation.startTime = start;
  animation.onfinish = done ?? (() => animation.cancel());
  return animation;
}

function sendGlyph(
  cell: Cell,
  glyph: Glyph,
  pose: GlyphPose,
  spring: SpringConfig,
  start: number,
) {
  const { from, to, timing } = glyph.roll.headFor(pose, spring, start);

  void nextTick(() => {
    if (!glyph.el) return;
    glyph.animation?.cancel();
    glyph.animation = play(
      glyph.el,
      [frameOf(from), frameOf(to)],
      timing,
      start,
      to.presence === 0 ? () => removeGlyph(cell, glyph) : undefined,
    );
  });
}

function removeGlyph(cell: Cell, glyph: Glyph) {
  cell.glyphs = cell.glyphs.filter((other) => other !== glyph);
  triggerRef(cells);
}

/** One change of the text. */
interface Step {
  trend: 1 | -1;
  time: number;
  /** From 0, right after the last change, to 1, with all the time it needs. */
  pace: number;
}

/** Puts `text` in the cell, or nothing, and sends off what stood there. */
function swapGlyph(
  cell: Cell,
  text: string | null,
  { trend, time, pace }: Step,
  delay = 0,
) {
  // Words only fade: rolling them would draw the eye away from the numbers.
  const side = cell.isDigit ? trend : 0;
  const leaving = cell.current;
  const start = leaving && !leaving.roll.isResting(time) ? time : time + delay;

  if (leaving) {
    const gone = { offset: -side, presence: 0 };
    const response = ROLL_OUT.response * Math.max(pace, MIN_PACE);
    sendGlyph(cell, leaving, gone, { ...ROLL_OUT, response }, start);
  }
  if (text === null) {
    cell.current = null;
    return;
  }

  // Stepping back right away brings back the glyph that is still leaving.
  const returning = cell.glyphs.find(
    (glyph) =>
      glyph !== leaving &&
      glyph.text === text &&
      glyph.roll.poseAt(time).offset * side >= 0,
  );
  const arriving =
    returning ?? createGlyph(text, { offset: side * pace, presence: 1 - pace });
  if (!returning) cell.glyphs = [...cell.glyphs, arriving];
  cell.current = arriving;
  sendGlyph(cell, arriving, GLYPH_IN_PLACE, ROLL_IN, returning ? time : start);
}

const widthOf = (el: HTMLElement | null) =>
  el ? parseFloat(getComputedStyle(el).width) : 0;

/** Lets the text around a cell move over smoothly as the cell takes its new width. */
function resizeCell(cell: Cell, start: number) {
  const from = widthOf(cell.el);

  void nextTick(() => {
    if (!cell.el) return;
    cell.resize?.cancel();
    const to = widthOf(cell.el);
    cell.resize = play(
      cell.el,
      [{ width: `${from}px` }, { width: `${to}px` }],
      springTiming(RESIZE),
      start,
      cell.current ? undefined : () => removeCell(cell),
    );
  });
}

function removeCell(cell: Cell) {
  cells.value = cells.value.filter((other) => other !== cell);
}

/** `next` with the cells that are closing still in front of the one they stood before. */
function withClosingCells(next: Cell[], previous: Cell[]) {
  const all = [...next];
  let follower: Cell | undefined;
  for (const cell of [...previous].reverse()) {
    if (!next.includes(cell)) {
      all.splice(follower ? all.indexOf(follower) : all.length, 0, cell);
    }
    follower = cell;
  }
  return all;
}

let lastStepAt = -Infinity;

function rollTo(text: string, previousText: string) {
  const parts = splitNumericText(text);
  const previous = cells.value;
  const next = parts.map(
    (part) => previous.find(({ key }) => key === part.key) ?? createCell(part),
  );

  // Without a number in common, such as "No notes" and "1 note", nothing rolls.
  const sharesNumber = next.some(
    (cell) => cell.isDigit && previous.includes(cell),
  );
  if (!sharesNumber || prefersReducedMotion()) {
    cells.value = parts.map(restingCell);
    return;
  }

  const time = performance.now();
  const step = {
    trend: numericTrend(previousText, text),
    time,
    pace: clamp((time - lastStepAt) / UNHURRIED_MS, 0, 1),
  };
  lastStepAt = time;

  let followers = 0;
  for (let index = parts.length - 1; index >= 0; index--) {
    const cell = next[index]!;
    const part = parts[index]!;
    cell.isSeparator = part.isSeparator;
    if (!part.isDigit) followers = 0;
    if (cell.current?.text === part.text) continue;

    // Every digit is as wide as the next, so only a new place moves its neighbours.
    if (!cell.current || !cell.isDigit) resizeCell(cell, time);
    const delay = part.isDigit ? followers++ * FOLLOW_MS : 0;
    swapGlyph(cell, part.text, step, delay);
  }

  for (const cell of previous) {
    if (next.includes(cell) || !cell.current) continue;
    resizeCell(cell, time);
    swapGlyph(cell, null, step);
  }

  cells.value = withClosingCells(next, previous);
}

watch(() => String(props.value), rollTo);
</script>

<template>
  <span class="relative inline-flex whitespace-pre tabular-nums">
    <span class="sr-only">{{ value }}</span>
    <!-- The zero-width space keeps an empty cell as tall as its neighbours and
         on their baseline. -->
    <span
      v-for="cell in cells"
      :key="cell.key"
      :ref="(el) => (cell.el = el as HTMLElement | null)"
      aria-hidden="true"
      class="relative inline-flex select-none before:content-['\200b']"
      :class="cell.isDigit && 'justify-end'"
    >
      <!-- Fonts raise a colon between digits, which they only see in one piece
           of text: a separator is drawn between two zeros, clipped away. -->
      <span
        v-for="glyph in cell.glyphs"
        :key="glyph.id"
        :ref="(el) => (glyph.el = el as HTMLElement | null)"
        :class="[
          glyph === cell.current
            ? 'relative'
            : ['absolute top-0', cell.isDigit ? 'right-0' : 'left-0'],
          cell.isSeparator && 'invisible',
        ]"
        >{{ glyph.text
        }}<span
          v-if="cell.isSeparator"
          class="visible absolute inset-0 flex justify-center [clip-path:inset(-1em_0)]"
          >0{{ glyph.text }}0</span
        ></span
      >
    </span>
  </span>
</template>
