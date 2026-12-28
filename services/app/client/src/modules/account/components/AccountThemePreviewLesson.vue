<script setup lang="ts">
import { NotebookText } from '@lucide/vue';
import type { ThemePreviewPalette } from '@/modules/account/utils/themePreviewPalettes';

defineProps<{
  palette: ThemePreviewPalette;
  /**
   * Short in every language, so it ends before the middle, where the system's
   * preview turns from light to dark.
   */
  name: string;
  room: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasNotes?: boolean;
}>();
</script>

<template>
  <g :transform="`translate(${x} ${y})`">
    <rect :width="width" :height="height" rx="8" :class="palette.block" />
    <text
      x="7.5"
      y="12.2"
      font-size="9.5"
      class="fill-current font-semibold"
      :class="palette.ink"
    >
      {{ name }}
    </text>
    <text
      x="7.5"
      y="22.2"
      font-size="8"
      class="fill-current"
      :class="palette.muted"
    >
      {{ room }}
    </text>
    <NotebookText
      v-if="hasNotes"
      :x="width - 15.5"
      y="4.2"
      :size="9.5"
      :class="palette.muted"
    />
  </g>
</template>
