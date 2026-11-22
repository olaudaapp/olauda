<script setup lang="ts">
import { computed, ref } from 'vue';
import { useScrollFade } from '@/common/composables/useScrollFade';

const wrapperRef = ref<HTMLElement | null>(null);
const { fadeMask, onScroll: handleScroll } = useScrollFade(wrapperRef, {
  axis: 'horizontal',
});

const maskStyle = computed(() => ({
  webkitMaskImage: fadeMask.value,
  maskImage: fadeMask.value,
}));
</script>

<template>
  <div
    ref="wrapperRef"
    class="overflow-x-auto w-full transition-all duration-300 scrollbar-hide"
    :style="maskStyle"
    @scroll="handleScroll"
  >
    <slot />
  </div>
</template>
