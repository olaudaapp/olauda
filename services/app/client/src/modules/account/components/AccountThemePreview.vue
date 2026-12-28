<script setup lang="ts">
import { computed, useId } from 'vue';
import type { ThemeMode } from '@/common/composables/useTheme';
import {
  themePreviewPalettes,
  type ThemePreviewScene,
} from '@/modules/account/utils/themePreviewPalettes';
import AccountThemePreviewDesktop from './AccountThemePreviewDesktop.vue';
import AccountThemePreviewPhone from './AccountThemePreviewPhone.vue';

const props = defineProps<{ theme: ThemeMode }>();

const scenes = computed<ThemePreviewScene[]>(() =>
  props.theme === 'system' ? ['light', 'dark'] : [props.theme],
);

const clipId = useId();

// Previews the app as it is laid out here, with the sidebar or with the tab bar;
// CSS picks one, so resizing needs no script.
const layouts = [
  {
    name: 'phone',
    component: AccountThemePreviewPhone,
    width: 120,
    height: 184,
    // In viewBox units: the tab bar's inset plus its own radius, so its corners
    // share their centre with the frame's at any size.
    cornerRadius: 18,
    visibility: 'block sidebar:hidden',
  },
  {
    name: 'desktop',
    component: AccountThemePreviewDesktop,
    width: 168,
    height: 112,
    visibility: 'hidden sidebar:block',
  },
] as const;

const [phoneLayout] = layouts;

// Percentages of the frame's width and height scale the radius with the tile,
// which shrinks with the screen on phones.
const phoneCornerRadius = `${(phoneLayout.cornerRadius / phoneLayout.width) * 100}% / ${(phoneLayout.cornerRadius / phoneLayout.height) * 100}%`;
</script>

<template>
  <span
    class="relative block overflow-hidden rounded-(--phone-corner-radius) sidebar:rounded-xl after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-ghost-border"
    :style="{ '--phone-corner-radius': phoneCornerRadius }"
  >
    <svg
      v-for="layout in layouts"
      :key="layout.name"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      class="w-full h-auto"
      :class="layout.visibility"
      aria-hidden="true"
      focusable="false"
    >
      <!-- The light half reaches just under the dark one, so no gap shows
           between them, and no further, or it would shine through the dark
           half's rounded corners. -->
      <defs v-if="scenes.length > 1">
        <clipPath :id="`${clipId}-${layout.name}-light`">
          <rect :width="layout.width / 2 + 1" :height="layout.height" />
        </clipPath>
        <clipPath :id="`${clipId}-${layout.name}-dark`">
          <rect
            :x="layout.width / 2"
            :width="layout.width / 2"
            :height="layout.height"
          />
        </clipPath>
      </defs>

      <g
        v-for="scene in scenes"
        :key="scene"
        :clip-path="
          scenes.length > 1
            ? `url(#${clipId}-${layout.name}-${scene})`
            : undefined
        "
      >
        <component
          :is="layout.component"
          :palette="themePreviewPalettes[scene]"
        />
      </g>
    </svg>
  </span>
</template>
