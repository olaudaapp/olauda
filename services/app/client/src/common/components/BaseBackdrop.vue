<script setup lang="ts">
withDefaults(
  defineProps<{
    blurSize?: 'sm' | 'md' | 'lg';
    /**
     * `depth` sets the page back behind a dialog or sheet. `shade` is equally
     * dark in both themes, for looking at a picture. `frost` washes the page
     * out in the canvas colour, so content can sit right on it.
     */
    tint?: 'depth' | 'shade' | 'frost';
  }>(),
  {
    blurSize: 'md',
    tint: 'depth',
  },
);

const emit = defineEmits<{ (e: 'cancel'): void }>();

const blurClass = {
  sm: 'backdrop-blur-sm',
  md: 'backdrop-blur-md',
  lg: 'backdrop-blur-lg',
};

const tintClass = {
  depth: 'bg-depth',
  shade: 'bg-black/40',
  frost: 'bg-canvas/60',
};
</script>

<template>
  <div
    class="fixed inset-0 z-modal-overlay flex items-center justify-center"
    :class="[blurClass[blurSize], tintClass[tint]]"
    @click.self="emit('cancel')"
  >
    <slot></slot>
  </div>
</template>
