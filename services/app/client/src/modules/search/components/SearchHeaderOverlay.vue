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
 * over the frosted page. AppModalHost runs its enter and leave as the
 * `header-search` transition.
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
  input.value?.focus({ preventScroll: true });
}

function clearQuery() {
  query.value = '';
  focus();
}

defineExpose({ focus });
</script>

<template>
  <div role="dialog" aria-modal="true" :aria-label="label">
    <BaseBackdrop
      tint="frost"
      opacity="heavy"
      blur-size="lg"
      class="search-backdrop touch-none"
      @cancel="$emit('cancel')"
    />

    <!-- Reaches up under the bar, so results scroll beneath its fade, and
         keeps clear of a landscape notch or Dynamic Island at the sides. -->
    <div
      ref="results"
      class="search-results fixed inset-x-0 top-0 z-(--z-modal) lg:max-w-180 mx-auto pt-[calc(var(--header-height)+0.5rem)] lg:pt-[calc(var(--header-height)+2rem)] pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] overflow-y-auto overscroll-contain scroll-pt-[calc(var(--header-height)+0.5rem)] lg:scroll-pt-[calc(var(--header-height)+2rem)]"
      :style="{ maxHeight: `${visibleHeight}px` }"
    >
      <slot></slot>
    </div>

    <!-- Laid out like AppHeader's row, so the bar ends where the search
         button sits and the cancel button takes the account button's place. -->
    <div
      class="fixed top-0 lg:top-6 inset-x-0 lg:max-w-180 mx-auto z-(--z-modal) h-(--header-height) flex justify-center pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
    >
      <BaseScrollFade
        v-show="resultsScrollY > 0"
        class="search-scroll-fade inset-0 -bottom-4"
      />
      <div class="h-full w-full max-w-325 px-4 flex items-center gap-2">
        <div ref="barSlot" class="relative flex-1 min-w-0 h-10">
          <label
            class="search-bar absolute inset-0 isolate flex items-center cursor-text"
          >
            <BaseGlass aria-hidden="true" class="search-fill -z-10" />
            <span class="shrink-0 w-10 flex justify-center text-on-ghost-muted">
              <Search :size="20" />
            </span>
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
              class="search-input flex-1 min-w-0 h-full p-0 rounded-none bg-transparent border-none outline-none shadow-none text-on-ghost text-base/4 placeholder:text-on-ghost-subtle"
              :class="query ? 'pr-1' : 'pr-4'"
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

<style scoped>
/* Grow the bar first. By the time the list comes into focus the page
   behind it has lost enough detail for the two to stay distinct. */
.search-pull .search-bar {
  left: calc((100% - 2.5rem) * (1 - var(--pull)));
  @media (prefers-reduced-motion: reduce) {
    left: 0;
    opacity: var(--pull);
  }
}
.search-pull .search-fill {
  opacity: min(1, var(--pull) * 2);
}
.search-pull .search-input {
  opacity: clamp(0, var(--pull) * 2 - 0.5, 1);
  mask-image: linear-gradient(
    to left,
    transparent,
    black calc((1 - var(--pull)) * 3rem)
  );
}
.search-pull .search-backdrop {
  background-color: color-mix(
    in oklab,
    var(--color-canvas) calc(60% * var(--pull)),
    transparent
  );
  backdrop-filter: blur(calc(var(--blur-lg) * var(--pull) * var(--pull)));
}
.search-pull .search-results {
  --reveal: clamp(0, var(--pull) * 2 - 1, 1);
  opacity: var(--reveal);
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 calc((var(--reveal) - 1) * 1rem);
  }
}
.search-pull .search-cancel {
  opacity: clamp(0, var(--pull) * 2 - 0.5, 1);
  @media (prefers-reduced-motion: no-preference) {
    scale: calc(0.5 + 0.5 * var(--pull));
  }
  filter: blur(calc((1 - var(--pull)) * 4px));
}

/* Leaving, the page underneath is already live again. */
.header-search-leave-active {
  pointer-events: none;
}

/* The bar grows out of the button by its left edge, so its glass keeps both
   rounded ends, rim and shadow all the way. Only the bar itself lays out. */
.header-search-enter-active .search-bar {
  transition: left 500ms var(--ease-settle);
}
.header-search-leave-active .search-bar {
  transition: left 300ms var(--ease-settle);
}
/* Narrowed to its last 2.5rem: a circle over the header's search button, with
   its icon right where the button's is. */
.header-search-enter-from .search-bar,
.header-search-leave-to .search-bar {
  left: calc(100% - 2.5rem);
}
/* Hidden, the refraction measures zero and skips repainting its map for every
   frame of the resize; it draws once when the bar settles. */
.search-pull .search-fill :deep([data-glass-refraction]),
.header-search-enter-active .search-fill :deep([data-glass-refraction]),
.header-search-leave-active .search-fill :deep([data-glass-refraction]) {
  display: none;
}

/* The fill fades out while closing, so the circle it collapses into never
   outlives the bar and pops off over the button. */
.header-search-enter-active .search-fill {
  transition: opacity 200ms ease-out;
}
.header-search-leave-active .search-fill {
  transition: opacity 300ms cubic-bezier(0.5, 0, 1, 1);
}

.header-search-enter-active .search-input {
  transition: opacity 300ms ease-out 100ms;
}
.header-search-leave-active .search-input {
  transition: opacity 100ms linear;
}

/* The blur grows instead of fading in. Blur reads roughly logarithmically, so
   a radius that picks up speed only gradually looks like steady growth rather
   than a jump in its first frames. The tint rides along on the same curve.
   AppHeader times its group and account fades against these curves. */
.header-search-enter-active .search-backdrop {
  transition-property:
    -webkit-backdrop-filter, backdrop-filter, background-color;
  transition-duration: 500ms;
  transition-timing-function: cubic-bezier(0.45, 0, 0.2, 1);
}
.header-search-leave-active .search-backdrop {
  transition-property:
    -webkit-backdrop-filter, backdrop-filter, background-color;
  transition-duration: 300ms;
  transition-timing-function: cubic-bezier(0.8, 0, 0.55, 1);
}
.header-search-enter-from .search-backdrop,
.header-search-leave-to .search-backdrop {
  -webkit-backdrop-filter: blur(0);
  backdrop-filter: blur(0);
  background-color: transparent;
}

/* Quick and a little late, so the results land on blur that is already there. */
.header-search-enter-active .search-results,
.header-search-enter-active .search-scroll-fade {
  transition: opacity 200ms ease-out 100ms;
}
.header-search-leave-active .search-results,
.header-search-leave-active .search-scroll-fade {
  transition: opacity 100ms linear;
}

.header-search-enter-from .search-fill,
.header-search-leave-to .search-fill,
.header-search-enter-from .search-input,
.header-search-leave-to .search-input,
.header-search-enter-from .search-results,
.header-search-leave-to .search-results,
.header-search-enter-from .search-scroll-fade,
.header-search-leave-to .search-scroll-fade {
  opacity: 0;
}

.header-search-enter-active .search-cancel {
  transition:
    opacity 200ms linear,
    scale 450ms cubic-bezier(0.34, 1.4, 0.64, 1),
    filter 300ms cubic-bezier(0.25, 0.5, 0.75, 1);
}
.header-search-leave-active .search-cancel {
  transition:
    opacity 150ms linear,
    scale 200ms cubic-bezier(0.5, 0, 1, 1),
    filter 200ms cubic-bezier(0.25, 0, 0.3, 1);
}
.header-search-enter-from .search-cancel,
.header-search-leave-to .search-cancel {
  opacity: 0;
  scale: 0.5;
  filter: blur(4px);
}

/* Wide tablets launch from the sidebar, with no header button to return to. */
@media (width >= 64rem) {
  .search-pull .search-bar {
    left: 0;
    opacity: var(--pull);
  }
  .header-search-enter-active .search-bar,
  .header-search-leave-active .search-bar {
    transition:
      translate 300ms var(--ease-settle),
      opacity 150ms ease-out;
  }
  .header-search-enter-from .search-bar,
  .header-search-leave-to .search-bar {
    left: 0;
    translate: 0 -0.5rem;
    opacity: 0;
  }
}
</style>
