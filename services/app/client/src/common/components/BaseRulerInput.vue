<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useResizeObserver } from '@vueuse/core';
import {
  useFieldDescription,
  useFieldInvalid,
} from '@/common/composables/useFormField';
import { useRuler, type RulerFrame } from '@/common/composables/useRuler';
import { clamp } from '@/common/utils/clamp';
import { haptic } from '@/common/utils/haptics';
import { TICK_GAP, rulerPaths } from '@/common/utils/ruler';

/**
 * A number, or none, on a ruler that is pulled along under a needle: slowly to
 * the tick, thrown or tapped to a round number. It can be typed as well.
 */
const props = defineProps<{
  id: string;
  /** What one tick stands for, and the last of them. */
  step: number;
  max: number;
  /** How many ticks apart numbers stand on the ruler. */
  labelEvery: number;
  unit: string;
  /** What screen readers say while there is no number. */
  emptyText: string;
}>();

const model = defineModel<number | null>({ required: true });

const isInvalid = useFieldInvalid(() => props.id);
const describedBy = useFieldDescription(() => props.id);

const NO_NUMBER = '–';
const NEEDLE_X = 28;
const NUMBERS_HEIGHT = 20;

const lastTick = computed(() => props.max / props.step);
const labels = computed(() =>
  Array.from(
    { length: Math.floor(lastTick.value / props.labelEvery) },
    (_, index) => (index + 1) * props.labelEvery,
  ),
);

const tick = computed({
  get: () => (model.value ?? 0) / props.step,
  set: (chosen) => {
    model.value = chosen * props.step || null;
  },
});

const rulerEl = useTemplateRef('rulerEl');
const passedEl = useTemplateRef('passedEl');
const tallEl = useTemplateRef('tallEl');
const shortEl = useTemplateRef('shortEl');
const labelsEl = useTemplateRef('labelsEl');
const needleEl = useTemplateRef('needleEl');

let width = 0;

/** Past the renderer: a frame costs a handful of attributes. */
function draw(frame: RulerFrame) {
  const { offset, speed, raised, grown } = frame;
  width ||= rulerEl.value!.clientWidth;
  const paths = rulerPaths({
    offset,
    lastTick: lastTick.value,
    before: NEEDLE_X + TICK_GAP,
    after: width - NEEDLE_X + TICK_GAP,
    crest: 7 + 5 * raised,
    // At speed the wave flattens out into a swell, and gathers as it lands.
    spread: 20 + 6 * raised + 22 * Math.min(speed, 1.5),
    grown,
  });
  passedEl.value!.setAttribute('d', paths.passed);
  tallEl.value!.setAttribute('d', paths.tall);
  shortEl.value!.setAttribute('d', paths.short);

  const needle = (26 + 3 * raised) * grown(0);
  needleEl.value!.setAttribute('d', needle > 0.5 ? `M0 0v${-needle}` : '');

  labelsEl.value!.setAttribute('transform', `translate(${-offset} 0)`);
  [...labelsEl.value!.children].forEach((label, index) => {
    // A number clears out before it gets to the needle.
    const x = labels.value[index]! * TICK_GAP - offset;
    const isClear = clamp((x - 11) / 9, 0, 1);
    label.setAttribute('opacity', String(isClear * clamp(grown(x), 0, 1)));
  });

  show(frame);
}

/** Over this, in px/ms, numbers pass too fast to roll, and under this they do again. */
const RUSH = { from: 0.35, until: 0.2 };
/** A phone that is told of every tick of a throw only hums. */
const FEEL_EVERY_MS = 30;

/** The number at the needle. The form only hears of the one it comes to rest on. */
const shown = ref(model.value);
const isRushing = ref(false);
let feltAt = 0;

const isTyping = ref(false);
/** Stays as typed while the number it comes to is rounded. */
const typed = ref('');
const text = computed(() =>
  isTyping.value ? typed.value : String(shown.value ?? ''),
);

function show({ offset, speed, isHeld, isByHand, now }: RulerFrame) {
  isRushing.value = speed > (isRushing.value ? RUSH.until : RUSH.from);
  const nearest = clamp(Math.round(offset / TICK_GAP), 0, lastTick.value);
  const number = nearest * props.step || null;
  if (number === shown.value) return;
  shown.value = number;
  if (isHeld) typed.value = String(number ?? '');
  if (!isByHand || now - feltAt < FEEL_EVERY_MS) return;
  feltAt = now;
  haptic('selection');
}

const { handlers, redraw } = useRuler({
  el: rulerEl,
  needleX: NEEDLE_X,
  numbersHeight: NUMBERS_HEIGHT,
  lastTick,
  tick,
  draw,
});
useResizeObserver(rulerEl, () => {
  width = 0;
  redraw();
});

function startTyping() {
  typed.value = String(model.value ?? '');
  isTyping.value = true;
}

function tickOf(text: string) {
  const number = Number(text);
  return number && clamp(Math.round(number / props.step), 1, lastTick.value);
}

// Pulled or tapped elsewhere, it no longer is what was typed.
watch(tick, (chosen) => {
  if (tickOf(typed.value) !== chosen) typed.value = String(model.value ?? '');
});

/** A frame later: Chrome takes a selection the click has just undone for one still there. */
function selectAll(event: Event) {
  const input = event.target as HTMLInputElement;
  requestAnimationFrame(() => input.select());
}

function onType(event: Event) {
  const input = event.target as HTMLInputElement;
  typed.value = input.value.replace(/\D/g, '');
  // Vue would leave a letter in the field, as nothing in here changes with it.
  input.value = typed.value;
  tick.value = tickOf(typed.value);
}
</script>

<template>
  <div class="relative h-10 field-surface has-focus-visible:field-focused!">
    <!-- The number rolls along with the ruler, under the field it is typed in. -->
    <span
      aria-hidden="true"
      class="absolute inset-y-0 left-3 flex items-center gap-1 text-base/5 tabular-nums transition-colors duration-focus"
      :class="text ? 'text-on-ghost' : 'text-on-ghost-subtle'"
    >
      <span v-if="isTyping" class="invisible">{{ text || NO_NUMBER }}</span>
      <span v-else-if="isRushing">{{ text || NO_NUMBER }}</span>
      <BaseNumericText v-else :value="text || NO_NUMBER" />
      <span :id="`${id}-unit`" :class="text && 'text-on-ghost-muted'">{{
        unit
      }}</span>
    </span>
    <input
      :id="id"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :value="text"
      :placeholder="NO_NUMBER"
      :aria-labelledby="`${id}-label ${id}-unit`"
      :aria-invalid="isInvalid"
      :aria-describedby="describedBy"
      class="absolute inset-y-0 left-0 w-20 bg-transparent pl-3 text-base/5 tabular-nums outline-none"
      :class="
        isTyping
          ? 'text-on-ghost placeholder:text-on-ghost-subtle'
          : 'text-transparent placeholder:text-transparent'
      "
      @focus="startTyping"
      @blur="isTyping = false"
      @click="selectAll"
      @input="onType"
    />

    <!-- A label, so a click hands the arrow keys to the control inside. -->
    <label
      ref="rulerEl"
      class="ruler absolute -inset-y-px -right-px left-22 cursor-grab touch-pan-y overflow-hidden rounded-r-lg select-none active:cursor-grabbing"
      v-on="handlers"
      @mousedown.prevent
    >
      <input
        v-model.number="tick"
        type="range"
        min="0"
        :max="lastTick"
        :aria-labelledby="`${id}-label`"
        :aria-valuetext="model === null ? emptyText : `${model} ${unit}`"
        class="sr-only"
      />
      <svg
        aria-hidden="true"
        class="size-full"
        fill="none"
        stroke-width="2"
        stroke-linecap="round"
      >
        <!-- Everything stands on the bottom edge, with the needle at 0. -->
        <svg :x="NEEDLE_X" y="100%" class="overflow-visible">
          <path
            ref="shortEl"
            class="stroke-ghost-press forced-colors:stroke-[GrayText]"
          />
          <path
            ref="tallEl"
            class="stroke-ghost forced-colors:stroke-[GrayText]"
          />
          <path
            ref="passedEl"
            class="forced-colors:stroke-[CanvasText]"
            :class="shown === null ? 'stroke-ghost' : 'stroke-on-ghost'"
          />
          <path
            ref="needleEl"
            stroke-width="3"
            class="transition-colors duration-focus forced-colors:stroke-[Highlight]"
            :class="shown === null ? 'stroke-ghost' : 'stroke-accent'"
          />
          <g ref="labelsEl">
            <text
              v-for="label in labels"
              :key="label"
              :x="label * TICK_GAP"
              y="-26.5"
              text-anchor="middle"
              dominant-baseline="central"
              class="fill-on-ghost-muted text-2xs font-medium tabular-nums forced-colors:fill-[CanvasText]"
            >
              {{ label * step }}
            </text>
          </g>
        </svg>
      </svg>
    </label>
  </div>
</template>

<style scoped>
/* The scale runs out softly on both sides. */
.ruler {
  mask-image: linear-gradient(
    to right,
    transparent,
    black 24px calc(100% - 36px),
    transparent
  );
}
</style>
