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
  <div role="dialog" aria-modal="true" :aria-label="label">
    <BaseBackdrop
      tint="frost"
      opacity="heavy"
      blur-size="lg"
      class="search-frost overflow-auto overscroll-none"
      @cancel="$emit('cancel')"
    />
    <!-- Center the full results area, keeping the field still for shorter lists. -->
    <div
      class="search-stage fixed inset-6 z-(--z-modal) m-auto max-w-144 max-h-144 flex flex-col pointer-events-none"
    >
      <div
        class="search-field relative isolate shrink-0 flex items-center h-13 pl-5 pr-3 gap-3 cursor-text pointer-events-auto"
        @click="focus"
      >
        <BaseGlass clouded class="-z-10" />
        <BaseButton
          v-if="nested"
          :icon="ChevronLeft"
          size="md"
          class="-mx-2"
          :aria-label="t('common.actions.back')"
          @mousedown.prevent
          @click="$emit('back')"
        />
        <Search
          v-else
          :size="22"
          :stroke-width="1.8"
          class="text-on-ghost-muted shrink-0"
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
          v-if="query"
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
.desktop-search-enter-active .search-frost {
  transition: opacity 220ms ease-out;
}
.desktop-search-enter-active .search-field {
  transition:
    transform 320ms var(--ease-spring),
    opacity 120ms ease-out;
}
.desktop-search-enter-active .search-content {
  transition:
    transform 280ms var(--ease-settle) 40ms,
    opacity 160ms ease-out 40ms;
}
.desktop-search-leave-active {
  pointer-events: none;
}
.desktop-search-leave-active .search-stage * {
  pointer-events: none;
}
.desktop-search-leave-active .search-frost,
.desktop-search-leave-active .search-field,
.desktop-search-leave-active .search-content {
  transition:
    opacity 130ms ease-in,
    transform 130ms ease-in;
}
.desktop-search-enter-from .search-frost,
.desktop-search-leave-to .search-frost,
.desktop-search-enter-from .search-field,
.desktop-search-leave-to .search-field,
.desktop-search-enter-from .search-content,
.desktop-search-leave-to .search-content {
  opacity: 0;
}
.desktop-search-enter-from .search-field,
.desktop-search-leave-to .search-field {
  transform: translateY(0.75rem) scale(0.94);
}
.desktop-search-enter-from .search-content,
.desktop-search-leave-to .search-content {
  transform: translateY(-0.75rem);
}
</style>
