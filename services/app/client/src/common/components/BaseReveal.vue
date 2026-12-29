<script setup lang="ts">
defineProps<{ show: boolean }>();
</script>

<template>
  <Transition name="reveal">
    <div v-if="show" class="reveal">
      <div class="min-h-0"><slot></slot></div>
    </div>
  </Transition>
</template>

<style scoped>
/*
 * For what appears above content already on screen, often once data has loaded.
 * Its row and the margins the page gives it open from zero, so the content
 * eases down instead of being shoved by a full line. Clipped only while the row
 * opens, so nothing cuts a focus ring off.
 */
.reveal {
  display: grid;
  grid-template-rows: 1fr;
}

.reveal-enter-active,
.reveal-leave-active {
  transition:
    grid-template-rows 500ms var(--ease-settle),
    margin 500ms var(--ease-settle),
    opacity 150ms linear;
}

.reveal-enter-active > div,
.reveal-leave-active > div {
  overflow: hidden;
}

.reveal-enter-from,
.reveal-leave-to {
  grid-template-rows: 0fr;
  margin-block: 0;
  opacity: 0;
}
</style>
