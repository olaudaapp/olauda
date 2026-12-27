<script setup lang="ts">
import { useTemplateRef, type InputHTMLAttributes } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResizeObserver, useScroll, useWindowSize } from '@vueuse/core';
import { Search, X } from '@lucide/vue';
import {
  clipAroundCapsule,
  GLASS_SHADOW_REACH,
} from '@/common/utils/shadowClip';

/**
 * Touch search. It grows out of AppHeader's search button: the bar
 * slides out to the left carrying the button's icon, and the results fade in
 * over the frosted page.
 */
defineProps<{
  label: string;
  placeholder: string;
  /** Wires the input up as the combobox controlling the results. */
  inputAttrs: InputHTMLAttributes;
}>();

defineEmits<{ cancel: [] }>();

const query = defineModel<string>({ required: true });

const { t } = useI18n();
const input = useTemplateRef('input');
const results = useTemplateRef('results');
const barSlot = useTemplateRef('barSlot');
const cancel = useTemplateRef('cancel');

// The on-screen keyboard only shrinks the visual viewport; sized to the
// layout viewport, the last results would stay out of reach behind it.
const { height: visibleHeight } = useWindowSize({ type: 'visual' });

const { y: resultsScrollY } = useScroll(results);

/**
 * Cuts the bar out of the cancel button's shadow, so the two sit side by side
 * on one plane instead of the button hovering over the bar. Measured by
 * layout, which the button's entering scale leaves alone; the bar's end next
 * to the button stays put while it grows.
 */
function clipCancelShadow() {
  const button: unknown = cancel.value?.$el;
  const bar = barSlot.value;
  if (!(button instanceof HTMLElement) || !bar) return;
  const surface = button.querySelector<HTMLElement>('[data-glass-surface]');
  if (!surface) return;
  const clip = clipAroundCapsule(
    button.offsetWidth,
    button.offsetHeight,
    GLASS_SHADOW_REACH,
    {
      left: bar.offsetLeft - button.offsetLeft,
      top: bar.offsetTop - button.offsetTop,
      width: bar.offsetWidth,
      height: bar.offsetHeight,
    },
  );
  if (clip) surface.style.clipPath = clip;
  else surface.style.removeProperty('clip-path');
}

useResizeObserver(barSlot, clipCancelShadow);

function focus() {
  if (results.value) results.value.scrollTop = 0;
  input.value?.focus({ preventScroll: true });
}

function clearQuery() {
  query.value = '';
  focus();
}

defineExpose({ focus });
</script>

<template>
  <div data-search-overlay role="dialog" aria-modal="true" :aria-label="label">
    <BaseBackdrop
      tint="frost"
      opacity="heavy"
      blur-size="lg"
      class="search-backdrop touch-none"
      @cancel="$emit('cancel')"
    />

    <!-- Reaches up under the bar, so results scroll beneath its fade, and
         keeps clear of a landscape notch or Dynamic Island at the sides.
         They start where the bar does. -->
    <div
      ref="results"
      class="search-results fixed inset-x-0 top-0 z-(--z-modal) lg:max-w-180 mx-auto pt-[calc(var(--header-height)+0.5rem)] lg:pt-[calc(var(--header-height)+2rem)] pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[calc(env(safe-area-inset-left,0px)+var(--header-start)-(--spacing(4)))] overflow-y-auto overscroll-contain scroll-pt-[calc(var(--header-height)+0.5rem)] lg:scroll-pt-[calc(var(--header-height)+2rem)]"
      :style="{ maxHeight: `${visibleHeight}px` }"
    >
      <slot></slot>
    </div>

    <!-- Laid out like AppHeader's row, so the bar ends where the search
         button sits and the cancel button takes the account button's place. -->
    <div
      class="search-row fixed top-0 lg:top-6 inset-x-0 lg:max-w-180 mx-auto z-(--z-modal) h-(--header-height) flex justify-center pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
    >
      <BaseScrollFade
        v-show="resultsScrollY > 0"
        class="search-scroll-fade inset-0 -bottom-4"
      />
      <div
        class="h-full w-full max-w-325 pr-4 pl-(--header-start) flex items-center gap-2"
      >
        <div ref="barSlot" class="relative flex-1 min-w-0 h-10">
          <label
            class="search-bar absolute inset-0 isolate flex items-center cursor-text"
          >
            <BaseGlass :refraction="false" class="search-fill -z-10" />
            <span class="search-icon shrink-0 w-10 flex justify-center">
              <Search :size="20" />
            </span>
            <span
              class="search-input flex items-center flex-1 min-w-0 h-full overflow-clip"
            >
              <input
                ref="input"
                v-model="query"
                v-bind="inputAttrs"
                type="text"
                :aria-label="label"
                enterkeyhint="go"
                :placeholder="placeholder"
                autocomplete="off"
                spellcheck="false"
                class="flex-1 min-w-0 h-full p-0 rounded-none bg-transparent border-none outline-none shadow-none text-on-ghost text-base/4 placeholder:text-on-ghost-subtle"
                :class="query ? 'mr-1' : 'mr-4'"
              />
              <BaseButton
                v-if="query"
                class="shrink-0 mr-2"
                size="xs"
                :icon="X"
                :aria-label="t('common.actions.clear')"
                @mousedown.prevent
                @click="clearQuery"
              />
            </span>
          </label>
        </div>

        <BaseButton
          ref="cancel"
          variant="glass"
          class="search-cancel"
          :icon="X"
          :aria-label="t('common.actions.cancel')"
          @click="$emit('cancel')"
        />
      </div>
    </div>
  </div>
</template>

<style>
/* Shared with AppHeader so the buttons and overlay stay in step. Taps
   interpolate the same progress the finger controls directly. */
@property --search-reveal {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}
/* How far the finger draws the search down once it is all there. */
@property --search-stretch {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}

.search-reveal {
  --search-reveal: 0;
  --search-stretch: 0px;
  transition: 290ms cubic-bezier(0.29, 0.32, 0.28, 1);
  transition-property: --search-reveal, --search-stretch;
}
.search-reveal.search-open {
  --search-reveal: 1;
  transition-duration: 440ms;
  transition-timing-function: cubic-bezier(0.21, 0.68, 0.28, 1);
}
/* Also while a released pull springs open, hence after .search-open. */
.search-reveal.search-pull {
  --search-reveal: var(--pull);
  --search-stretch: var(--pull-stretch);
  transition: none;
}
@starting-style {
  .search-reveal.search-open {
    --search-reveal: 0;
  }
}
</style>

<style scoped>
/* The leading edge follows the finger at first and comes to rest with
   zero slope at the threshold. Neither rounded end gets stretched. */
.search-bar {
  --extension: calc(
    var(--search-reveal) + var(--search-reveal) * var(--search-reveal) *
      (1 - var(--search-reveal))
  );
  left: calc((100% - 2.5rem) * (1 - var(--extension)));
}
.search-fill {
  opacity: min(1, var(--search-reveal) * 2);
}
.search-icon {
  color: color-mix(
    in oklab,
    var(--color-on-ghost-muted) calc(var(--search-reveal) * 100%),
    var(--color-on-ghost)
  );
}
.search-input {
  opacity: clamp(0, var(--search-reveal) * 1.6 - 0.2, 1);
}
.search-input input {
  mask-image: linear-gradient(
    to left,
    transparent,
    black calc((1 - var(--search-reveal)) * 3rem)
  );
}

.search-backdrop {
  background-color: color-mix(
    in oklab,
    var(--color-canvas) calc(60% * var(--search-reveal)),
    transparent
  );
  backdrop-filter: blur(
    calc(
      var(--blur-lg) * var(--search-reveal) * var(--search-reveal) *
        (3 - 2 * var(--search-reveal))
    )
  );
}

.search-results,
.search-scroll-fade {
  --progress: clamp(0, (var(--search-reveal) - 0.3) / 0.7, 1);
  opacity: calc(var(--progress) * var(--progress) * (3 - 2 * var(--progress)));
}
.search-results {
  translate: 0 calc((var(--progress) - 1) * 0.75rem + var(--search-stretch));
}
/* Hangs from the top edge, so it gives less than the results below it. */
.search-row {
  translate: 0 calc(var(--search-stretch) / 3);
}
.search-cancel {
  opacity: clamp(0, var(--search-reveal) * 2 - 0.4, 1);
  scale: calc(
    1 - 0.35 * (1 - var(--search-reveal)) * (1 - var(--search-reveal))
  );
  transition: none;
}

/* A wide tablet has a sidebar instead of a button to grow from. */
@media (width >= 64rem), (prefers-reduced-motion: reduce) {
  .search-bar {
    left: 0;
    opacity: var(--search-reveal);
  }
}
@media (prefers-reduced-motion: reduce) {
  .search-results {
    translate: none;
  }
  .search-cancel {
    scale: none;
  }
}
</style>
