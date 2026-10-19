<script setup lang="ts">
import { useInputMode } from '@/common/composables/useInputMode';
import type { HelpSection } from '@/common/types';

withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    sections?: HelpSection[];
  }>(),
  { description: undefined, sections: () => [] },
);

const emit = defineEmits<{ close: [] }>();

const { forInputMode } = useInputMode();
</script>

<template>
  <Teleport to="body">
    <BaseModal :open="open" sheet @cancel="emit('close')">
      <template #title>{{ title }}</template>
      <template #content>
        <div class="leading-[1.6] [&_b]:text-inherit! [&_strong]:text-inherit!">
          <!-- eslint-disable vue/no-v-html -- bundled translation markup, not user input -->
          <p v-if="description" v-html="description"></p>
          <template v-for="section in sections" :key="section.title">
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
