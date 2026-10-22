<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSchoolHolidayCountdown } from '@/modules/schedule/composables/useSchoolHolidayCountdown';

const props = defineProps<{ showQuote: boolean }>();

const i18n = useI18n();
const locale = i18n.locale;

const randomIndex = ref<number | null>(null);
const isVisible = ref(false);

const { daysToHolidays, isSettled } = useSchoolHolidayCountdown();

// Rendering with a marker tells whether a tagline counts down to the
// holidays, whatever form vue-i18n stores the message in.
const HOLIDAY_MARKER = '\u0000';
const countsDownToHolidays = (index: number) =>
  i18n
    .t(`dashboard.taglines.${index}`, { daysToHoliday: HOLIDAY_MARKER })
    .includes(HOLIDAY_MARKER);

const displayQuote = computed(() => {
  if (!props.showQuote || randomIndex.value === null) return '';
  return i18n.t(`dashboard.taglines.${randomIndex.value}`, {
    daysToHoliday: daysToHolidays.value,
  });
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

// Picked once the holidays are known, so a countdown is only ever a choice
// when it has a number to show.
function pickTagline() {
  const quotes = i18n.tm('dashboard.taglines');

  const shownIndexes = Array.from(
    { length: quotes?.length ?? 0 },
    (_, index) => index,
  ).filter(
    (index) => daysToHolidays.value !== null || !countsDownToHolidays(index),
  );

  if (shownIndexes.length > 0) {
    randomIndex.value =
      shownIndexes[Math.floor(Math.random() * shownIndexes.length)]!;

    setTimeout(() => {
      isVisible.value = true;
    }, 100);
  }
}

watch(
  isSettled,
  (settled) => {
    if (settled && randomIndex.value === null) pickTagline();
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex flex-col gap-1 font-sans">
    <p class="text-sm font-medium text-on-ghost-muted m-0!">
      {{
        new Date().toLocaleDateString(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      }}
    </p>
    <p class="text-xl md:text-2xl font-semibold text-on-ghost m-0! min-h-7">
      <span
        v-for="(char, index) in quoteGraphemes"
        :key="index"
        class="italic [font-synthesis-style:none] pr-1 -mr-1 transition-[opacity,filter,transform] duration-250"
        :class="isVisible ? 'opacity-100 blur-none' : 'opacity-0 blur-[3px]'"
        :style="{ transitionDelay: `${index * 6}ms` }"
      >
        {{ char }}
      </span>
    </p>
  </div>
</template>
