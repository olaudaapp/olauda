<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScheduleDayCircle from './ScheduleDayCircle.vue';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import type { Holiday } from '@/modules/schedule/types';
import type { OpenTaskCounts } from '@/modules/tasks/composables/useOpenTaskCounts';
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
  /** A day's open tasks, undefined until they have loaded. */
  openTasksOn: (isoDate: string) => OpenTaskCounts | undefined;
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

const labelListFormat = computed(
  () => new Intl.ListFormat(locale.value, { style: 'narrow', type: 'unit' }),
);

/** Below a date, its open homework and Dalton tasks, then its exams; each only if any. */
function taskLabelsOf(iso: string) {
  const counts = props.openTasksOn(iso);
  const labels: string[] = [];
  if (!counts) return labels;
  if (counts.assignments > 0) {
    labels.push(t('tasks.open_count_short', counts.assignments));
  }
  if (counts.exams > 0) labels.push(t('tasks.exam_count', counts.exams));
  return labels;
}

/**
 * Visible labels below a date: "Free" on the first day of each connected
 * holiday band in a row, followed by its open tasks and exams.
 */
function dayLabelsOf(iso: string) {
  const holiday = holidaysByDate.value.get(iso);
  const labels = holiday && !holiday.joinsPrevious ? [t('schedule.free')] : [];
  return [...labels, ...taskLabelsOf(iso)];
}

/*
 * A day off names its holiday, which the band behind it only marks. The
 * label stands in for the button's content, so it names the tasks as well.
 */
function dayLabel(day: MonthDay) {
  const date = dayNameFormat.value.format(day.date);
  const holiday = holidaysByDate.value.get(day.iso)?.holiday;
  const name = holiday
    ? t('schedule.holiday_date', {
        date,
        holiday: localizedName(holiday.name, locale.value),
      })
    : date;
  return labelListFormat.value.format([name, ...taskLabelsOf(day.iso)]);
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
      class="grid grid-cols-5 py-2 select-none transition-colors duration-300 ease-out not-first-of-type:border-t motion-reduce:transition-none"
      :class="[
        pickedIn(week.monday) === null
          ? 'border-ghost-border'
          : 'border-transparent',
        {
          'transition-none! [&_*]:transition-none!':
            stage?.instant && stage.row.monday === week.monday,
        },
      ]"
    >
      <button
        v-for="day in week.days"
        :key="day.iso"
        type="button"
        class="group relative flex cursor-pointer flex-col items-center outline-none transition-opacity duration-300 ease-out motion-reduce:transition-none"
        :class="{ 'pointer-events-none opacity-0': !isShown(day, week.monday) }"
        :tabindex="day.inMonth ? undefined : -1"
        :aria-hidden="day.inMonth ? undefined : 'true'"
        :aria-label="dayLabel(day)"
        :aria-current="day.iso === today ? 'date' : undefined"
        @click="emit('select', day.iso, week.monday)"
      >
        <span class="relative flex w-full justify-center">
          <!-- Gone while the row stands in for the day picker, which marks
               no holidays. -->
          <span
            v-if="holidaysByDate.has(day.iso)"
            aria-hidden="true"
            class="absolute inset-y-0 bg-action transition-opacity duration-300 ease-out motion-reduce:transition-none"
            :class="[
              holidayBandClass(day.iso),
              { 'opacity-0': pickedIn(week.monday) !== null },
            ]"
          />
          <ScheduleDayCircle
            :label="dayNumberFormat.format(day.date)"
            :is-today="day.iso === today"
            :is-filled="isFilled(day, week.monday)"
            :on-action="
              holidaysByDate.has(day.iso) && pickedIn(week.monday) === null
            "
          />
        </span>
        <!-- Room for both labels in every row, so rows keep one height and
             nothing moves once the tasks load. Gone with the band while the
             row stands in for the day picker. -->
        <span
          aria-hidden="true"
          class="mt-1 flex h-8 w-full flex-col items-center text-xs text-on-ghost-muted transition-opacity duration-300 ease-out motion-reduce:transition-none"
          :class="{ 'opacity-0': pickedIn(week.monday) !== null }"
        >
          <span
            v-for="label in dayLabelsOf(day.iso)"
            :key="label"
            class="max-w-full truncate px-0.5"
          >
            {{ label }}
          </span>
        </span>
      </button>
    </div>
  </section>
</template>
