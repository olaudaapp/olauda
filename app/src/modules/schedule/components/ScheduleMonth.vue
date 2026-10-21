<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScheduleDayCircle from './ScheduleDayCircle.vue';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import type { Holiday } from '@/modules/schedule/types';
import { localizedName } from '@/common/utils/localizedName';
import { monthHolidaysOf } from '@/modules/schedule/utils/holidays';
import {
  firstDayOfMonth,
  schoolWeeksOf,
  type MonthDay,
} from '@/modules/schedule/utils/monthWeeks';

const props = defineProps<{
  month: number;
  today: string;
  /** The holidays known around the month, which may run into it. */
  holidays: readonly Holiday[];
  /** The zoom between a day and the months, while it runs through this month. */
  stage: MonthZoomStage | null;
}>();

const emit = defineEmits<{
  (e: 'select', date: string, monday: string): void;
}>();

const { t, locale } = useI18n();

const weeks = computed(() => schoolWeeksOf(props.month));
const holidaysByDate = computed(() =>
  monthHolidaysOf(weeks.value, props.holidays),
);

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

/** A day off names its holiday, which the band behind it only marks. */
function dayLabel(day: MonthDay) {
  const date = dayNameFormat.value.format(day.date);
  const holiday = holidaysByDate.value.get(day.iso)?.holiday;
  return holiday
    ? t('schedule.holiday_date', {
        date,
        holiday: localizedName(holiday.name, locale.value),
      })
    : date;
}

/*
 * Days off next to each other in a row share one band. Where it ends, it
 * rounds off along the date's circle, half its size-10 out from the day's
 * middle.
 */
function holidayBandClass(iso: string) {
  const holiday = holidaysByDate.value.get(iso);
  return [
    holiday?.joinsPrevious ? 'left-0' : 'left-1/2 -ml-5 rounded-l-full',
    holiday?.joinsNext ? 'right-0' : 'right-1/2 -mr-5 rounded-r-full',
  ];
}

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
        class="group relative flex cursor-pointer justify-center outline-none transition-opacity duration-300 ease-out motion-reduce:transition-none"
        :class="{ 'pointer-events-none opacity-0': !isShown(day, week.monday) }"
        :tabindex="day.inMonth ? undefined : -1"
        :aria-hidden="day.inMonth ? undefined : 'true'"
        :aria-label="dayLabel(day)"
        :aria-current="day.iso === today ? 'date' : undefined"
        @click="emit('select', day.iso, week.monday)"
      >
        <!-- Gone while the row stands in for the day picker, which marks
             no holidays. -->
        <span
          v-if="holidaysByDate.has(day.iso)"
          aria-hidden="true"
          class="absolute inset-y-0 bg-ghost-hover transition-opacity duration-300 ease-out motion-reduce:transition-none"
          :class="[
            holidayBandClass(day.iso),
            { 'opacity-0': pickedIn(week.monday) !== null },
          ]"
        />
        <ScheduleDayCircle
          :label="dayNumberFormat.format(day.date)"
          :is-today="day.iso === today"
          :is-filled="isFilled(day, week.monday)"
        />
      </button>
    </div>
  </section>
</template>
