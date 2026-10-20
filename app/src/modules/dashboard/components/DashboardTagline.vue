<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { daysUntilBerlinHolidays } from '@/modules/dashboard/utils/holidays';

const props = defineProps<{ showQuote: boolean }>();

const i18n = useI18n();
const locale = i18n.locale;

const randomIndex = ref<number | null>(null);
const isVisible = ref(false);

const daysToHoliday = daysUntilBerlinHolidays(new Date());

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
    daysToHoliday,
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

onMounted(() => {
  const quotes = i18n.tm('dashboard.taglines');

  const shownIndexes = Array.from(
    { length: quotes?.length ?? 0 },
    (_, index) => index,
  ).filter((index) => daysToHoliday !== null || !countsDownToHolidays(index));

  if (shownIndexes.length > 0) {
    randomIndex.value =
      shownIndexes[Math.floor(Math.random() * shownIndexes.length)]!;

    setTimeout(() => {
      isVisible.value = true;
    }, 100);
  }
});
</script>

<template>
  <p class="text-base font-sans m-0! min-h-6">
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
