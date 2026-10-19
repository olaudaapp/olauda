<script setup lang="ts">
import { ref } from 'vue';
import { Info } from '@lucide/vue';
import { useInputMode } from '@/common/composables/useInputMode';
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

const { forInputMode } = useInputMode();

const isModalOpen = ref(false);

const openModal = () => (isModalOpen.value = true);
const closeModal = () => (isModalOpen.value = false);
</script>

<template>
  <div class="flex items-center" :title="props.title">
    <div
      class="relative flex items-center justify-center cursor-pointer text-on-ghost-muted transition-colors duration-100 hover:text-on-ghost touch-target after:min-w-12 after:min-h-12"
      @click="openModal"
    >
      <Info :size="props.iconSize" />
    </div>
  </div>

  <Teleport to="body">
    <BaseModal :open="isModalOpen" sheet @cancel="closeModal">
      <template #title>{{ props.title }}</template>
      <template #content>
        <div class="leading-[1.6] [&_b]:text-inherit! [&_strong]:text-inherit!">
          <!-- eslint-disable vue/no-v-html -- bundled translation markup, not user input -->
          <p v-if="props.description" v-html="props.description"></p>
          <template v-for="section in props.sections" :key="section.title">
            <h3>{{ section.title }}</h3>
            <p v-html="forInputMode(section.description)"></p>
          </template>
          <!-- eslint-enable vue/no-v-html -->
          <slot></slot>
        </div>
      </template>
    </BaseModal>
  </Teleport>
</template>
