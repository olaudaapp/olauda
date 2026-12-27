<script setup lang="ts">
import { computed } from 'vue';
import { devicePlatform } from '@/common/utils/devicePlatform';
import { keyLabels } from '@/common/utils/shortcutLabel';

const props = defineProps<{ keys: string[] }>();

const { isMac } = devicePlatform();
const labels = computed(() => keyLabels(props.keys));
</script>

<template>
  <span class="inline-flex items-center" :class="isMac ? 'gap-0.5' : 'gap-1'">
    <!-- macOS sets the keys of a shortcut side by side, without a plus. -->
    <template v-for="(label, index) in labels" :key="index">
      <BaseKbd>{{ label }}</BaseKbd>
      <span
        v-if="!isMac && index < labels.length - 1"
        class="text-sm select-none font-sans text-on-ghost-muted"
      >
        +
      </span>
    </template>
  </span>
</template>
