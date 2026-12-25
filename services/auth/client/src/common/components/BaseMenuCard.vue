<script setup lang="ts">
import { ref } from 'vue';

defineOptions({ inheritAttrs: false });

withDefaults(defineProps<{ open?: boolean }>(), { open: true });

const emit = defineEmits<{
  (e: 'after-leave'): void;
}>();

const menuEl = ref<HTMLElement | null>(null);

defineExpose({ menuEl });
</script>

<template>
  <Transition appear name="fade-dropdown" @after-leave="emit('after-leave')">
    <div
      v-if="open"
      ref="menuEl"
      v-bind="$attrs"
      class="absolute flex flex-col items-stretch bg-surface border border-ghost-border rounded-xl min-w-45 shadow-menu overflow-hidden gap-0 z-(--z-menu) outline-none"
    >
      <slot></slot>
    </div>
  </Transition>
</template>
