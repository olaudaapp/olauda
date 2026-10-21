<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScheduleDayCircle from './ScheduleDayCircle.vue';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import {
  firstDayOfMonth,
  schoolWeeksOf,
  type MonthDay,
} from '@/modules/schedule/utils/monthWeeks';

const props = defineProps<{
  month: number;
  today: string;
  /** The zoom between a day and the months, while it runs through this month. */
  stage: MonthZoomStage | null;
}>();

const emit = defineEmits<{
  (e: 'select', date: string, monday: string): void;
}>();

const { locale } = useI18n();

const weeks = computed(() => schoolWeeksOf(props.month));

const headingParts = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    month: 'long',
    year: 'numeric',
  }).formatToParts(firstDayOfMonth(props.month)),
);
const dayNumberFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: 'numeric' }),
);
const dayNameFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }),
);

/** The row turning into the day picker, which then shows a day picked. */
const pickedIn = (monday: string) =>
  props.stage?.row.monday === monday ? props.stage.picked : null;

/*
 * The days of the months around fill the row only while it stands in for
 * the day picker, which shows the whole week.
 */
const isShown = (day: MonthDay, monday: string) =>
  day.inMonth || pickedIn(monday) !== null;

const isFilled = (day: MonthDay, monday: string) =>
  day.iso === (pickedIn(monday) ?? props.today);
</script>

<template>
  <section :data-month="month">
    <h2 data-month-block class="pt-6 pb-2 text-xl font-bold text-on-ghost">
      <span
        v-for="(part, index) in headingParts"
        :key="index"
        :class="{ 'font-normal': part.type === 'year' }"
        >{{ part.value }}</span
      >
    </h2>

    <div
      v-for="week in weeks"
      :key="week.monday"
      data-month-block
      :data-month-row="week.monday"
      class="grid grid-cols-5 py-2 select-none"
      :class="{
        '[&_*]:transition-none!':
          stage?.instant && stage.row.monday === week.monday,
      }"
    >
      <button
        v-for="day in week.days"
        :key="day.iso"
        type="button"
        class="group flex cursor-pointer justify-center outline-none transition-opacity duration-300 ease-out motion-reduce:transition-none"
        :class="{ 'pointer-events-none opacity-0': !isShown(day, week.monday) }"
        :tabindex="day.inMonth ? undefined : -1"
        :aria-hidden="day.inMonth ? undefined : 'true'"
        :aria-label="dayNameFormat.format(day.date)"
        :aria-current="day.iso === today ? 'date' : undefined"
        @click="emit('select', day.iso, week.monday)"
      >
        <ScheduleDayCircle
          :label="dayNumberFormat.format(day.date)"
          :is-today="day.iso === today"
          :is-filled="isFilled(day, week.monday)"
        />
      </button>
    </div>
  </section>
</template>
