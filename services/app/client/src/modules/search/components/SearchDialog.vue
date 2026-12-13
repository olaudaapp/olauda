<script setup lang="ts">
import { useTemplateRef, type InputHTMLAttributes } from 'vue';
import { useI18n } from 'vue-i18n';
import { Search, X } from '@lucide/vue';
import { useBottomFadeMask } from '@/modules/search/composables/useBottomFadeMask';

/** The search on wider screens: a dialog centred over the shaded page. */
defineProps<{
  label: string;
  placeholder: string;
  /** Wires the input up as the combobox controlling the results. */
  inputAttrs: InputHTMLAttributes;
}>();

defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const query = defineModel<string>({ required: true });

const input = useTemplateRef('input');
const { fadeMask } = useBottomFadeMask(useTemplateRef('scroller'));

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
  <BaseBackdrop @cancel="$emit('cancel')">
    <div
      role="dialog"
      aria-modal="true"
      :aria-label="label"
      class="bg-surface border border-ghost-border rounded-2xl w-[calc(100%-32px)] max-w-140 overflow-hidden fixed text-left z-(--z-modal)"
    >
      <div class="flex items-center gap-3 p-4 border-b border-ghost-border">
        <Search :size="20" class="text-on-ghost-subtle shrink-0" />
        <input
          ref="input"
          v-model="query"
          v-bind="inputAttrs"
          type="text"
          :aria-label="label"
          :placeholder="placeholder"
          autocomplete="off"
          spellcheck="false"
          class="flex-1 w-full p-0 rounded-none bg-transparent border-none outline-none shadow-none text-on-ghost text-base/4 placeholder:text-on-ghost-subtle"
        />
        <BaseButton
          v-if="query"
          class="shrink-0 -my-1"
          size="xs"
          :icon="X"
          :aria-label="t('common.actions.clear')"
          @mousedown.prevent
          @click="clearQuery"
        />
      </div>

      <div
        ref="scroller"
        class="max-h-105 overflow-y-auto"
        :style="{ maskImage: fadeMask }"
      >
        <slot></slot>
      </div>
    </div>
  </BaseBackdrop>
</template>

<style scoped>
.search-pull {
  background-color: color-mix(
    in oklab,
    var(--color-black) calc(40% * var(--pull)),
    transparent
  );
  backdrop-filter: blur(calc(var(--blur-md) * var(--pull)));
}
.search-pull [role='dialog'] {
  opacity: var(--pull);
  @media (prefers-reduced-motion: no-preference) {
    scale: calc(1.1 - 0.1 * var(--pull));
  }
  filter: blur(calc((1 - var(--pull)) * 12px));
}
</style>
