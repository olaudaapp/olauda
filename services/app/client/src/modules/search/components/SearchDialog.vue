<script setup lang="ts">
import { useTemplateRef, type InputHTMLAttributes } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronLeft, Search, X } from '@lucide/vue';

defineProps<{
  label: string;
  placeholder: string;
  inputAttrs: InputHTMLAttributes;
  nested: boolean;
  /** Shows the short launcher instead of a list of results. */
  launching: boolean;
}>();

defineEmits<{ cancel: []; back: [] }>();

const { t } = useI18n();
const query = defineModel<string>({ required: true });
const input = useTemplateRef('input');

function focus() {
  input.value?.focus({ preventScroll: true });
}

function clearQuery() {
  query.value = '';
  focus();
}

defineExpose({ focus });
</script>

<template>
  <div
    class="search-dialog fixed inset-0 z-(--z-modal) grid justify-items-center p-6 overflow-hidden overscroll-none"
    role="dialog"
    aria-modal="true"
    :aria-label="label"
    @click.self="$emit('cancel')"
  >
    <div
      class="search-frost relative col-start-1 row-start-2 w-full max-w-144 pointer-events-none"
      :class="{ 'search-frost-short': launching }"
      aria-hidden="true"
    >
      <div v-for="layer in 4" :key="layer" class="search-blur"></div>
    </div>
    <div
      class="relative col-start-1 row-start-2 w-full max-w-144 h-full flex flex-col pointer-events-none"
    >
      <div
        class="search-field relative isolate shrink-0 flex items-center h-13 pl-4 pr-3 gap-3 cursor-text pointer-events-auto"
        @click="focus"
      >
        <!-- Looks like BaseGlass, without a backdrop filter of its own: the
             page behind it is already blurred. -->
        <div
          class="search-glass absolute inset-0 -z-10 rounded-full bg-frost shadow-menu inset-shadow-rim"
          aria-hidden="true"
        ></div>
        <BaseButton
          v-if="nested"
          :icon="ChevronLeft"
          size="md"
          class="search-back -mx-2"
          :aria-label="t('common.actions.back')"
          @mousedown.prevent
          @click="$emit('back')"
        />
        <Search
          v-else
          :size="22"
          :stroke-width="1.8"
          class="text-on-ghost-muted shrink-0 w-6"
        />
        <input
          ref="input"
          v-model="query"
          v-bind="inputAttrs"
          type="text"
          :aria-label="label"
          :placeholder="placeholder"
          autocomplete="off"
          spellcheck="false"
          class="flex-1 min-w-0 h-full bg-transparent border-none outline-none shadow-none text-lg tracking-tight text-on-ghost placeholder:text-on-ghost-muted"
        />
        <BaseButton
          class="search-clear"
          :inert="!query"
          size="sm"
          surface
          :icon="X"
          :aria-label="t('common.actions.clear')"
          @mousedown.prevent
          @click="clearQuery"
        />
      </div>
      <div class="search-content relative flex-1 min-h-0">
        <div
          class="search-scroller h-full pt-2 pb-20 scroll-pt-4 scroll-pb-20 overflow-y-auto overscroll-contain scrollbar-hide *:pointer-events-auto"
        >
          <slot></slot>
        </div>
        <template v-if="!launching">
          <div
            v-for="layer in 3"
            :key="layer"
            class="search-edge-blur"
            aria-hidden="true"
          ></div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-dialog {
  /* The blur growing for a list, and SearchResults uncovering its rows with it. */
  --search-grow: 520ms cubic-bezier(0.3, 0.1, 0.1, 1);
  /* Center the full results area, keeping the field still for shorter lists. */
  grid-template-rows: 1fr min(100%, 36rem) 1fr;
}

/* Covers the full results area whatever is in it, so typing never changes the
   blur. Only the launcher is shorter. */
.search-frost {
  height: 100%;
  transition: height var(--search-grow);
}
.search-frost-short {
  height: 11rem;
}

/* What the blur animates by. Fading the layers in would be simpler, but every
   half-transparent layer rounds the page's colors a little, and stacked up
   that shows as a flicker on flat surfaces. */
@property --search-blur {
  syntax: '<length>';
  inherits: false;
  initial-value: 0px;
}
@property --search-cap {
  syntax: '<number>';
  inherits: false;
  initial-value: 1;
}

/* A layer's fade mixes what is behind it with its blur. Unless the two are
   close, that reads as sharp text with a glow, so the blur builds up in small
   steps, each starting where the one before is in full effect. Layers cost
   by their area: keep the fades short rather than leaving out a step. */
.search-blur,
.search-edge-blur {
  position: absolute;
  /* Eased at both ends; a linear fade shows where it starts on bright cards. */
  --stops:
    transparent, rgb(0 0 0 / 3%) calc(0.1 * var(--fade)),
    rgb(0 0 0 / 10%) calc(0.2 * var(--fade)),
    rgb(0 0 0 / 35%) calc(0.4 * var(--fade)),
    rgb(0 0 0 / 65%) calc(0.6 * var(--fade)),
    rgb(0 0 0 / 90%) calc(0.8 * var(--fade)),
    rgb(0 0 0 / 97%) calc(0.9 * var(--fade)), black var(--fade);
  backdrop-filter: blur(var(--search-blur));
}
.search-blur {
  inset: calc(-1 * var(--spread));
  mask-image:
    linear-gradient(to right, var(--stops)),
    linear-gradient(to left, var(--stops)),
    linear-gradient(to bottom, var(--stops)),
    linear-gradient(to top, var(--stops));
  mask-composite: intersect;
  transition:
    --search-blur 240ms cubic-bezier(0.2, 0.75, 0.3, 1),
    --search-cap 240ms cubic-bezier(0.2, 0.75, 0.3, 1),
    background-color 240ms ease-out;
}
.search-blur:nth-child(1) {
  --search-blur: 0.8px;
  --spread: 11.5rem;
  --fade: 2rem;
}
.search-blur:nth-child(2) {
  --search-blur: 2px;
  --spread: 9.5rem;
  --fade: 3rem;
}
.search-blur:nth-child(3) {
  --search-blur: 5px;
  --spread: 6.5rem;
  --fade: 3.5rem;
}
.search-blur:nth-child(4) {
  --search-blur: 16px;
  --search-cap: 4;
  --spread: 3rem;
  --fade: 5rem;
  background-color: color-mix(in oklab, var(--color-canvas) 58%, transparent);
}

/* Tinting with the canvas would leave a dark patch on every lighter surface.
   Brightening fourfold clips whatever is brighter than a quarter, and
   darkening by as much restores the rest: text and icons sink back, surfaces
   keep their exact color. */
html.dark .search-blur:nth-child(4) {
  backdrop-filter: brightness(var(--search-cap))
    brightness(calc(1 / var(--search-cap))) blur(var(--search-blur));
  background-color: transparent;
}

@supports not (backdrop-filter: blur(1px)) {
  .search-frost .search-blur:last-child {
    background-color: var(--color-canvas);
  }
}

/* Always there while a list is, so no change in its length moves or switches
   them; the padding at its end lets the last row scroll clear. Rows pass
   under the field in a short fade, and at the bottom go out of focus the way
   the page around the search does. */
.search-scroller {
  mask-image:
    linear-gradient(to bottom, transparent, black 1rem),
    linear-gradient(
      to top,
      transparent,
      rgb(0 0 0 / 15%) 1rem,
      rgb(0 0 0 / 85%) 3rem,
      black 4rem
    );
  mask-composite: intersect;
}
.search-edge-blur {
  /* Wider than the list, so a blurred highlight is not cut off at its sides. */
  inset-inline: -1rem;
  bottom: 0;
  height: var(--reach);
  mask-image: linear-gradient(to bottom, var(--stops));
  pointer-events: none;
}
.search-edge-blur:nth-last-child(3) {
  --search-blur: 0.8px;
  --reach: 5rem;
  --fade: 1.25rem;
}
.search-edge-blur:nth-last-child(2) {
  --search-blur: 2px;
  --reach: 3.75rem;
  --fade: 1.25rem;
}
.search-edge-blur:nth-last-child(1) {
  --search-blur: 5px;
  --reach: 2.5rem;
  --fade: 2rem;
}

.search-field {
  transition: opacity 150ms cubic-bezier(0.18, 0.7, 0.25, 1);
}

/* Keep the caret and hit targets still while the glass expands around them. */
.search-glass {
  transition: transform 420ms cubic-bezier(0.18, 0.92, 0.24, 1);
}

.search-content {
  transition:
    transform 380ms cubic-bezier(0.2, 0.85, 0.25, 1),
    opacity 210ms cubic-bezier(0.26, 0.64, 0.28, 1);
}

.search-dialog[inert] {
  .search-blur {
    --search-blur: 0px;
    --search-cap: 1;
    background-color: transparent;
  }
  .search-field,
  .search-content {
    opacity: 0;
    transition:
      opacity 130ms ease-out,
      transform 170ms ease-out;
  }
  .search-glass {
    transform: scale(0.97);
    transition: transform 170ms ease-out;
  }
  .search-content {
    transform: translateY(-0.5rem);
  }
}

@starting-style {
  .search-frost .search-blur {
    --search-blur: 0px;
    --search-cap: 1;
    background-color: transparent;
  }
  .search-field,
  .search-content {
    opacity: 0;
  }
  .search-glass {
    transform: scale(0.95);
  }
}

.search-clear {
  transition:
    opacity 110ms ease-out,
    transform 220ms var(--ease-settle),
    background-color 120ms,
    scale 120ms;
}
.search-clear[inert] {
  opacity: 0;
  transform: scale(0.75);
}
.search-back {
  animation: search-back 230ms var(--ease-settle);
}
@keyframes search-back {
  from {
    opacity: 0.5;
    transform: translateX(0.25rem);
  }
}
</style>
