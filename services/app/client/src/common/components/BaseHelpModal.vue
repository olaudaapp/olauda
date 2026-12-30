<script setup lang="ts">
import { useSlots } from 'vue';
import { useInputMode } from '@/common/composables/useInputMode';
import { useNativePresentation } from '@/common/composables/useNativePresentation';
import { showNativeHelp } from '@/common/utils/nativeSheet';
import type { HelpSection } from '@/common/types';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    sections?: HelpSection[];
    /** Needed where the help opens from a modal that is itself `elevated`. */
    elevated?: boolean;
  }>(),
  { description: undefined, sections: () => [] },
);

const emit = defineEmits<{ close: [] }>();

const slots = useSlots();
const { forInputMode } = useInputMode();

// Help that is only text shows as the system's sheet in the iOS app; content
// passed in the slot keeps the web's.
const { webOpen } = useNativePresentation(
  () => props.open,
  async () => {
    await showNativeHelp({
      title: props.title,
      description: props.description,
      sections: props.sections.map((section) => ({
        title: section.title,
        text: forInputMode(section.description),
      })),
    });
    emit('close');
  },
  () => !slots.default,
);
</script>

<template>
  <Teleport to="body">
    <BaseModal
      :open="webOpen"
      sheet
      :elevated="elevated"
      @cancel="emit('close')"
    >
      <template #title>{{ title }}</template>
      <template #content>
        <div class="leading-relaxed [&_b]:text-inherit [&_strong]:text-inherit">
          <!-- eslint-disable vue/no-v-html -- bundled translation markup, not user input -->
          <p v-if="description" class="mb-4" v-html="description"></p>
          <template v-for="section in sections" :key="section.title">
            <h3 class="mb-1">{{ section.title }}</h3>
            <p class="mb-4" v-html="forInputMode(section.description)"></p>
          </template>
          <!-- eslint-enable vue/no-v-html -->
          <slot></slot>
        </div>
      </template>
    </BaseModal>
  </Teleport>
</template>
