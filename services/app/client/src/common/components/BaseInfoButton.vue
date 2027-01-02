<script setup lang="ts">
import { ref } from 'vue';
import { InfoIcon } from '@/common/icons';
import type { HelpSection } from '@/common/types';

const props = withDefaults(
  defineProps<{
    title: string;
    description?: string;
    sections?: HelpSection[];
    iconSize?: number;
    /** Needed inside a modal that is itself `elevated`. */
    elevated?: boolean;
  }>(),
  { iconSize: 20, description: undefined, sections: () => [] },
);

const isModalOpen = ref(false);
</script>

<template>
  <div class="flex items-center">
    <button
      type="button"
      class="relative shrink-0 rounded-full hover-brighten touch-target"
      :aria-label="props.title"
      :title="props.title"
      aria-haspopup="dialog"
      @click="isModalOpen = true"
    >
      <InfoIcon :size="props.iconSize" aria-hidden="true" />
    </button>
  </div>

  <BaseHelpModal
    :open="isModalOpen"
    :title="props.title"
    :description="props.description"
    :sections="props.sections"
    :elevated="props.elevated"
    @close="isModalOpen = false"
  >
    <!-- Passed on only when given, as help with content of its own keeps
         the web's sheet in the iOS app. -->
    <template v-if="$slots.default" #default><slot></slot></template>
  </BaseHelpModal>
</template>
