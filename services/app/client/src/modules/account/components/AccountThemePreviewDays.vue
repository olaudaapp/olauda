<script setup lang="ts">
import type { ThemePreviewPalette } from '@/modules/account/utils/themePreviewPalettes';

defineProps<{
  palette: ThemePreviewPalette;
  /** The middle of the selected day, which has two days on either side. */
  x: number;
  y: number;
  spacing: number;
  radius: number;
}>();

const DAYS = [7, 8, 9, 10, 11];
const SELECTED = 2;

/** From the middle of a digit down to its baseline. */
const DIGIT_DROP = 3.45;
</script>

<template>
  <circle :cx="x" :cy="y" :r="radius" :class="palette.accent" />
  <text
    v-for="(day, index) in DAYS"
    :key="day"
    :x="x + (index - SELECTED) * spacing"
    :y="y + DIGIT_DROP"
    font-size="9.5"
    text-anchor="middle"
    class="fill-current"
    :class="
      index === SELECTED ? 'font-bold text-white' : ['font-medium', palette.ink]
    "
  >
    {{ day }}
  </text>
</template>
