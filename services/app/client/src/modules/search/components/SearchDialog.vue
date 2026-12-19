<script setup lang="ts">
import { useTemplateRef, type InputHTMLAttributes } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronLeft, Search, X } from '@lucide/vue';
import { useScrollFade } from '@/common/composables/useScrollFade';

defineProps<{
  label: string;
  placeholder: string;
  inputAttrs: InputHTMLAttributes;
  nested: boolean;
}>();

defineEmits<{ cancel: []; back: [] }>();

const { t } = useI18n();
const query = defineModel<string>({ required: true });
const input = useTemplateRef('input');
const { fadeMask, onScroll } = useScrollFade(useTemplateRef('scroller'));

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
      class="relative isolate row-start-2 self-start w-full max-w-144 max-h-full flex flex-col pointer-events-none"
    >
      <div
        v-for="band in 3"
        :key="band"
        class="search-frost absolute inset-x-0 bottom-0 -z-10"
        :style="{ '--band': band - 1 }"
        aria-hidden="true"
      >
        <div v-for="layer in 3" :key="layer" class="search-blur"></div>
      </div>
      <div
        class="search-field relative isolate shrink-0 flex items-center h-13 pl-4 pr-3 gap-3 cursor-text pointer-events-auto"
        @click="focus"
      >
        <BaseGlass clouded :refraction="false" class="search-glass -z-10" />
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
      <div
        ref="scroller"
        class="search-content min-h-0 mt-2 overflow-y-auto overscroll-contain scrollbar-hide scroll-py-8 pointer-events-auto"
        :style="{ maskImage: fadeMask }"
        @scroll="onScroll"
      >
        <slot></slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-dialog {
  --band-height: 12rem;
  /* Center the full results area, keeping the field still for shorter lists. */
  grid-template-rows: 1fr min(100%, 3 * var(--band-height)) 1fr;
}

/* Split the maximum panel height into three overlapping bands. Each sees
   how much of the list reaches it, so they can soften together without
   resizing a filter or measuring results while the user types. */
.search-frost {
  --fade-width: 4rem;
  --tint: color-mix(in oklab, var(--color-canvas) 58%, transparent);
  container-type: size;
  top: calc(var(--band) * var(--band-height));
}

html.dark .search-frost {
  --tint: color-mix(in oklab, var(--color-canvas) 38%, transparent);
}

.search-blur {
  position: absolute;
  inset-inline: calc(-1 * var(--spread));
  top: 0;
  height: calc(var(--band-height) + var(--spread));
  --end: calc(100% - var(--fade-width));
  mask-image:
    linear-gradient(
      to right,
      transparent,
      black var(--fade-width) var(--end),
      transparent
    ),
    linear-gradient(
      transparent,
      black var(--start, 2rem) var(--end),
      transparent
    );
  mask-composite: intersect;
  transition:
    backdrop-filter 240ms cubic-bezier(0.2, 0.75, 0.3, 1),
    background-color 200ms ease-out;
}

.search-frost:first-child .search-blur {
  --start: var(--fade-width);
  top: calc(-1 * var(--spread));
  height: calc(var(--band-height) + 2 * var(--spread));
}

/* Each stronger blur starts inside the previous one's fully filtered area.
   Only the lightest edge ever blends directly with sharp text. */
.search-blur:first-child {
  --spread: 14rem;
  backdrop-filter: blur(0.8px);
}

.search-blur:nth-child(2) {
  --spread: 10rem;
  backdrop-filter: blur(2.5px);
}

.search-blur:last-child {
  --spread: 6rem;
  backdrop-filter: blur(8px);
  background-color: var(--tint);
}

@supports not (backdrop-filter: blur(1px)) {
  .search-blur:last-child {
    background-color: var(--color-canvas);
  }
}

@container (height <= 0px) {
  .search-frost .search-blur {
    backdrop-filter: none;
    background-color: transparent;
  }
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
  .search-frost .search-blur {
    backdrop-filter: none;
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
    backdrop-filter: none;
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
