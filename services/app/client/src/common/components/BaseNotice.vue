<script setup lang="ts">
import type { Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { CloseIcon } from '@/common/icons';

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
  <BaseReveal :show="show">
    <div
      class="flex items-center gap-2 type-secondary"
      :class="{ 'justify-center text-center': centered }"
    >
      <component :is="icon" :size="16" class="shrink-0" aria-hidden="true" />
      <span
        class="flex flex-wrap items-center gap-x-1.5"
        :class="centered ? 'justify-center' : 'flex-1'"
      >
        <slot />
      </span>
      <button
        v-if="dismissible"
        type="button"
        class="relative shrink-0 rounded-full hover-brighten touch-target"
        :aria-label="t('common.actions.hide_notice')"
        :title="t('common.actions.hide_notice')"
        @click="emit('dismiss')"
      >
        <CloseIcon :size="16" aria-hidden="true" />
      </button>
    </div>
  </BaseReveal>
</template>
