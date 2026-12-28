<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { CalendarDays, Home, ListTodo, NotebookText } from '@lucide/vue';
import { getAvatarData } from '@/common/utils/avatarColor';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import type { ThemePreviewPalette } from '@/modules/account/utils/themePreviewPalettes';
import AccountThemePreviewDays from './AccountThemePreviewDays.vue';
import AccountThemePreviewLesson from './AccountThemePreviewLesson.vue';

defineProps<{ palette: ThemePreviewPalette }>();

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());

const generatedAvatar = computed(() =>
  getAvatarData(user.value?.username || user.value?.email || ''),
);
const pictureClipId = useId();

const TABS = [Home, ListTodo, CalendarDays, NotebookText];
const SCHEDULE_TAB = 2;
const TAB_SPACING = 16.5;
const ICON_SIZE = 9.5;
</script>

<template>
  <rect width="168" height="112" :class="palette.canvas" />

  <!-- Its inset and radius add up to the frame's radius, so their corners
       share their centre. -->
  <rect x="5" y="5" width="22" height="102" rx="11" :class="palette.block" />
  <circle
    cx="16"
    :cy="16 + SCHEDULE_TAB * TAB_SPACING"
    r="8"
    :class="palette.block"
  />
  <component
    :is="icon"
    v-for="(icon, index) in TABS"
    :key="index"
    :x="16 - ICON_SIZE / 2"
    :y="16 + index * TAB_SPACING - ICON_SIZE / 2"
    :size="ICON_SIZE"
    :class="palette.ink"
  />

  <template v-if="user?.avatarUrl">
    <clipPath :id="pictureClipId">
      <circle cx="16" cy="96" r="6.5" />
    </clipPath>
    <image
      :href="user.avatarUrl"
      x="9.5"
      y="89.5"
      width="13"
      height="13"
      preserveAspectRatio="xMidYMid slice"
      :clip-path="`url(#${pictureClipId})`"
    />
  </template>
  <template v-else>
    <circle cx="16" cy="96" r="6.5" :fill="generatedAvatar.background" />
    <text
      x="16"
      y="98.9"
      font-size="8"
      text-anchor="middle"
      class="fill-current font-bold text-white"
    >
      {{ generatedAvatar.letter }}
    </text>
  </template>

  <AccountThemePreviewDays
    :palette="palette"
    :x="84"
    :y="16"
    :spacing="20"
    :radius="9"
  />
  <circle cx="154" cy="16" r="9" class="fill-current" :class="palette.ink" />
  <path
    d="M150.5 16H157.5M154 12.5V19.5"
    stroke="currentColor"
    stroke-width="1.4"
    stroke-linecap="round"
    :class="palette.onInk"
  />

  <AccountThemePreviewLesson
    :palette="palette"
    :name="t('courses.subjects.biology')"
    room="N204"
    :x="33"
    :y="32"
    :width="130"
    :height="36"
    has-notes
  />
  <AccountThemePreviewLesson
    :palette="palette"
    :name="t('courses.subjects.music')"
    room="M02"
    :x="33"
    :y="79"
    :width="130"
    :height="28"
  />

  <rect x="33" y="73" width="130" height="1" :class="palette.accent" />
  <circle cx="33" cy="73.5" r="2.5" :class="palette.accent" />
</template>
