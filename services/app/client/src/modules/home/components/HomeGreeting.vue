<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useHomeGreeting } from '@/modules/home/composables/useHomeGreeting';
import type { useHomeMoment } from '@/modules/home/composables/useHomeMoment';

const props = defineProps<{
  home: ReturnType<typeof useHomeMoment>;
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t, locale } = useI18n();
const { greeting, daysToSchool } = useHomeGreeting(props.home, props.schedule);

const { moment, facts } = props.home;

/** Holidays are measured by how much of them is left. */
const holidaysLeft = computed(() =>
  moment.value?.kind === 'holidays' && daysToSchool.value !== null
    ? t('schedule.school_starts_in', daysToSchool.value)
    : null,
);

/** Nobody needs the weekday during the holidays. */
const date = computed(() =>
  facts.value.now.toLocaleDateString(locale.value, {
    weekday: holidaysLeft.value ? undefined : 'long',
    day: 'numeric',
    month: 'long',
  }),
);

// v-for over a string iterates UTF-16 code units, which splits emoji into
// lone surrogates that render as U+FFFD.
const graphemes = computed(() =>
  Array.from(
    new Intl.Segmenter(locale.value, { granularity: 'grapheme' }).segment(
      greeting.value,
    ),
    ({ segment }) => segment,
  ),
);

/*
 * Some taglines are whole verses, which would fill a phone as a headline. The
 * lengths keep them to three lines at 390px, and to four at 320px.
 */
const LONG_GREETING_LENGTH = 40;
const VERY_LONG_GREETING_LENGTH = 64;
const sizeClass = computed(() => {
  const { length } = graphemes.value;
  if (length > VERY_LONG_GREETING_LENGTH) return 'text-xl/7';
  return length > LONG_GREETING_LENGTH ? 'text-2xl/8' : 'text-3xl/9';
});

const REVEAL_STAGGER_MS = 6;
/** Rendered hidden first, so there is something for the reveal to start from. */
const REVEAL_DELAY_MS = 100;
const isRevealed = ref(false);
let revealTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  greeting,
  (text) => {
    clearTimeout(revealTimer);
    isRevealed.value = false;
    if (!text) return;
    revealTimer = setTimeout(() => {
      isRevealed.value = true;
    }, REVEAL_DELAY_MS);
  },
  { immediate: true },
);
onScopeDispose(() => clearTimeout(revealTimer));
</script>

<template>
  <div class="flex flex-col gap-1">
    <p class="m-0 flex flex-wrap gap-x-3 text-base text-on-ghost-muted">
      <span>{{ date }}</span>
      <span v-if="holidaysLeft">{{ holidaysLeft }}</span>
    </p>
    <!-- Holds its place until the moment is known, which may have no greeting. -->
    <h1
      v-if="greeting || !moment"
      class="min-h-9 text-balance"
      :class="sizeClass"
      :aria-label="greeting"
    >
      <!-- Letter by letter for the reveal, so it is read from the label. -->
      <span aria-hidden="true">
        <span
          v-for="(char, index) in graphemes"
          :key="index"
          class="transition-[opacity,filter] duration-250"
          :class="isRevealed ? 'opacity-100 blur-none' : 'opacity-0 blur-[3px]'"
          :style="{ transitionDelay: `${index * REVEAL_STAGGER_MS}ms` }"
          >{{ char }}</span
        >
      </span>
    </h1>
  </div>
</template>
