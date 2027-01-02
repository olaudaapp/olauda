<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { HomeIcon, NoteIcon, ScheduleIcon, TaskIcon } from '@/common/icons';
import { tabIcon } from '@/common/utils/tabIcon';
import type { ThemePreviewPalette } from '@/modules/account/utils/themePreviewPalettes';
import AccountThemePreviewDays from './AccountThemePreviewDays.vue';
import AccountThemePreviewLesson from './AccountThemePreviewLesson.vue';

defineProps<{ palette: ThemePreviewPalette }>();

const { t } = useI18n();

const TABS = [HomeIcon, TaskIcon, ScheduleIcon, NoteIcon];
const SCHEDULE_TAB = 2;
const FIRST_TAB_X = 10;
const TAB_WIDTH = 25;
const ICON_SIZE = 10.5;
</script>

<template>
  <rect width="120" height="184" :class="palette.canvas" />

  <AccountThemePreviewDays
    :palette="palette"
    :x="60"
    :y="22"
    :spacing="21"
    :radius="10"
  />

  <AccountThemePreviewLesson
    :palette="palette"
    :name="t('courses.subjects.biology')"
    room="N204"
    :x="8"
    :y="40"
    :width="104"
    :height="41"
    has-notes
  />
  <AccountThemePreviewLesson
    :palette="palette"
    :name="t('courses.subjects.physics')"
    room="N108"
    :x="8"
    :y="91"
    :width="104"
    :height="27.5"
  />
  <AccountThemePreviewLesson
    :palette="palette"
    :name="t('courses.subjects.music')"
    room="M02"
    :x="8"
    :y="121.5"
    :width="104"
    :height="27.5"
  />

  <rect x="8" y="85.5" width="104" height="1" :class="palette.accent" />
  <circle cx="8" cy="86" r="2.25" :class="palette.accent" />

  <rect
    x="8.3"
    y="156.3"
    width="103.4"
    height="19.4"
    rx="9.7"
    stroke-width="0.6"
    :class="[palette.bar, palette.barRim]"
  />
  <rect
    :x="FIRST_TAB_X + SCHEDULE_TAB * TAB_WIDTH"
    y="158"
    :width="TAB_WIDTH"
    height="16"
    rx="8"
    :class="palette.block"
  />
  <component
    :is="tabIcon(icon)"
    v-for="(icon, index) in TABS"
    :key="index"
    :x="FIRST_TAB_X + (index + 0.5) * TAB_WIDTH - ICON_SIZE / 2"
    :y="166 - ICON_SIZE / 2"
    :size="ICON_SIZE"
    :class="palette.ink"
  />
</template>
