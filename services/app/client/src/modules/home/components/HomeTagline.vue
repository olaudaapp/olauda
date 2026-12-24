<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSchoolHolidayCountdown } from '@/modules/schedule/composables/useSchoolHolidayCountdown';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import {
  isSchoolMorning,
  taglineSchedule,
} from '@/modules/home/utils/taglines';

const { schedule } = defineProps<{
  schedule: ReturnType<typeof useSchedule>;
}>();
const { days, now, todayWeek, scheduleConfig, loadingLessons, loadingSubs } =
  schedule;

const i18n = useI18n();
const locale = i18n.locale;

const selectedKey = ref<string | null>(null);
const isVisible = ref(false);

const { daysToHolidays, isSettled } = useSchoolHolidayCountdown();

// Rendering the plural form with a marker as its count tells whether a
// tagline counts down to the holidays, whatever form vue-i18n stores the
// message in.
const HOLIDAY_MARKER = '\u0000';
const countsDownToHolidays = (key: string) =>
  i18n.t(key, { count: HOLIDAY_MARKER }, 2).includes(HOLIDAY_MARKER);

const ready = computed(
  () => isSettled.value && !loadingLessons.value && !loadingSubs.value,
);
const week = computed(() => {
  const index = todayWeek.value;
  if (
    !schedule.substitutionsLoadedFor(index) ||
    schedule.holidaysFailedFor(index)
  )
    return null;
  return taglineSchedule(
    schedule.scheduleOfWeek(index).effectiveLessons,
    scheduleConfig.value,
    now.value,
  );
});

const displayQuote = computed(() => {
  if (selectedKey.value === null) return '';
  if (selectedKey.value === 'home.taglines_longest_day') {
    const day = week.value?.longestDay;
    return day
      ? i18n.t('home.taglines_longest_day', {
          day: schedule.formatDayName(day, 'long'),
        })
      : '';
  }
  if (selectedKey.value === 'home.taglines_early_start') {
    const hour = week.value?.earlyHour;
    return hour ? i18n.t('home.taglines_early_start', { hour }) : '';
  }
  const daysLeft = daysToHolidays.value;
  return daysLeft === null
    ? i18n.t(selectedKey.value)
    : i18n.t(selectedKey.value, daysLeft);
});

// v-for over a string iterates UTF-16 code units, which splits emoji into
// lone surrogates that render as U+FFFD.
const quoteGraphemes = computed(() =>
  Array.from(
    new Intl.Segmenter(locale.value, { granularity: 'grapheme' }).segment(
      displayQuote.value,
    ),
    ({ segment }) => segment,
  ),
);

function pickTagline() {
  const quotes = i18n.tm('home.taglines');

  const keys = Array.from(
    { length: quotes?.length ?? 0 },
    (_, index) => `home.taglines.${index}`,
  ).filter(
    (key) => daysToHolidays.value !== null || !countsDownToHolidays(key),
  );

  if (week.value?.longestDay) keys.push('home.taglines_longest_day');
  if (week.value?.earlyHour) keys.push('home.taglines_early_start');

  if (isSchoolMorning(now.value, days.value)) {
    const morningQuotes = i18n.tm('home.taglines_weekday_morning');
    for (let index = 0; index < (morningQuotes?.length ?? 0); index++) {
      keys.push(`home.taglines_weekday_morning.${index}`);
    }
  }

  if (keys.length > 0) {
    selectedKey.value = keys[Math.floor(Math.random() * keys.length)]!;

    setTimeout(() => {
      isVisible.value = true;
    }, 100);
  }
}

watch(
  [ready, displayQuote, () => isSchoolMorning(now.value, days.value)],
  ([settled, quote, morning]) => {
    const morningEnded =
      !morning &&
      selectedKey.value?.startsWith('home.taglines_weekday_morning');
    if (settled && (!quote || morningEnded)) pickTagline();
  },
  { immediate: true },
);
</script>

<template>
  <p class="text-base font-sans m-0 min-h-6">
    <span class="text-on-ghost font-bold mr-2">{{
      new Date().toLocaleDateString(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    }}</span>
    <span
      v-for="(char, index) in quoteGraphemes"
      :key="index"
      class="italic [font-synthesis-style:none] font-medium text-on-ghost-muted pr-1 -mr-1 transition-[opacity,filter,transform] duration-250"
      :class="isVisible ? 'opacity-100 blur-none' : 'opacity-0 blur-[3px]'"
      :style="{ transitionDelay: `${index * 6}ms` }"
    >
      {{ char }}
    </span>
  </p>
</template>
