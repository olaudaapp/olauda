<script setup lang="ts">
import type { Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { X } from '@lucide/vue';

withDefaults(
  defineProps<{
    show: boolean;
    icon: Component;
    /** Off for a notice that must stay as long as its condition holds. */
    dismissible?: boolean;
    centered?: boolean;
  }>(),
  { dismissible: true, centered: false },
);

const emit = defineEmits<{ dismiss: [] }>();

const { t } = useI18n();
</script>

<template>
  <Transition name="notice-reveal">
    <div v-if="show" class="notice-reveal">
      <div class="min-h-0">
        <div
          class="flex items-center gap-2 text-sm text-on-ghost-muted"
          :class="{ 'justify-center text-center': centered }"
        >
          <component
            :is="icon"
            :size="16"
            class="shrink-0"
            aria-hidden="true"
          />
          <span
            class="m-0 flex flex-wrap items-center gap-x-1.5"
            :class="centered ? 'justify-center' : 'flex-1'"
          >
            <slot />
          </span>
          <button
            v-if="dismissible"
            type="button"
            class="relative shrink-0 rounded-full cursor-pointer text-on-ghost-muted hover:text-on-ghost transition-hover outline-none focus-visible:ring-2 focus-visible:ring-focus touch-target after:min-w-12 after:min-h-12"
            :aria-label="t('common.actions.hide_notice')"
            :title="t('common.actions.hide_notice')"
            @click="emit('dismiss')"
          >
            <X :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/*
 * A notice often appears once the data has loaded, above content already on
 * screen. Its row and the margins the page gives it open from zero, so that
 * content eases down instead of being shoved by a full line. The text is only
 * clipped while the row opens, so the dismiss button's focus ring is not.
 */
.notice-reveal {
  display: grid;
  grid-template-rows: 1fr;
}

.notice-reveal-enter-active,
.notice-reveal-leave-active {
  transition:
    grid-template-rows 500ms var(--ease-settle),
    margin 500ms var(--ease-settle),
    opacity 150ms linear;
}

.notice-reveal-enter-active > div {
  overflow: hidden;
}

.notice-reveal-enter-from,
.notice-reveal-leave-to {
  grid-template-rows: 0fr;
  margin-block: 0;
  opacity: 0;
}
</style>
