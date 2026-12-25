<script setup lang="ts">
import { useId } from 'vue';
import { useEventListener } from '@vueuse/core';

defineProps<{
  title: string;
  closeOnBackdrop?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    emit('close');
  }
});

const titleId = useId();

function handleBackdropClick() {
  emit('close');
}
</script>

<template>
  <div
    class="flex items-center justify-center"
    @click.self="closeOnBackdrop !== false && handleBackdropClick()"
  >
    <!-- A page of its own, not a dialog: calling it one would hide the language
         and the legal links around it from screen readers. The title changes
         with each step. -->
    <section :aria-labelledby="titleId" class="w-full max-w-105">
      <h2 :id="titleId" aria-level="1" aria-live="polite" class="mb-2!">
        {{ title }}
      </h2>

      <slot />
    </section>
  </div>
</template>
