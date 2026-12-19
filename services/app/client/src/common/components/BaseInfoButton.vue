<script setup lang="ts">
import { ref } from 'vue';
import { Info } from '@lucide/vue';
import type { HelpSection } from '@/common/types';

const props = withDefaults(
  defineProps<{
    title: string;
    description?: string;
    sections?: HelpSection[];
    iconSize?: number;
  }>(),
  { iconSize: 20, description: undefined, sections: () => [] },
);

const isModalOpen = ref(false);
</script>

<template>
  <div class="flex items-center" :title="props.title">
    <div
      class="relative flex items-center justify-center cursor-pointer text-on-ghost-muted transition-colors duration-100 hover:text-on-ghost touch-target after:min-w-12 after:min-h-12"
      @click="isModalOpen = true"
    >
      <Info :size="props.iconSize" />
    </div>
  </div>

  <BaseHelpModal
    :open="isModalOpen"
    :title="props.title"
    :description="props.description"
    :sections="props.sections"
    @close="isModalOpen = false"
  >
    <!-- Passed on only when given, as help with content of its own keeps
         the web's sheet in the iOS app. -->
    <template v-if="$slots.default" #default><slot></slot></template>
  </BaseHelpModal>
</template>
