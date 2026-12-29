<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScheduleDayCircle from './ScheduleDayCircle.vue';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import type { AbWeek, Holiday } from '@/modules/schedule/types';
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
  /** The weekdays with a column each. A week without school on one leaves it empty. */
  days: readonly number[];
  hasSchoolOn: (date: string) => boolean;
  today: string;
  selectedDate?: string;
  /** The holidays known around the month, which may run into it. */
  holidays: readonly Holiday[];
  /** Whether a day has lessons, undefined until they have loaded. */
  hasLessonsOn: (date: Date) => boolean | undefined;
  /** Whether the week of a Monday is an A or a B week, in a group with them. */
  abWeekOf: (monday: string) => AbWeek | null;
  /** A day's open tasks, undefined until they have loaded. */
  openTasksOn: (isoDate: string) => OpenTaskCounts | undefined;
  /** The zoom between a day and the months, while it runs through this month. */
  stage: MonthZoomStage | null;
}>();

const emit = defineEmits<{
  (e: 'select', date: string, monday: string): void;
}>();

const { t, locale } = useI18n();

const weeks = computed(() =>
  schoolWeeksOf(props.month, props.days, props.hasSchoolOn),
);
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

/** Below a date, its exams, then its open assignments; each only if any. */
function taskLabelsOf(iso: string) {
  const counts = props.openTasksOn(iso);
  const labels: string[] = [];
  if (!counts) return labels;
  if (counts.exams > 0) labels.push(t('tasks.exam_count', counts.exams));
  if (counts.assignments > 0) {
    labels.push(t('tasks.open_count_short', counts.assignments));
  }
  return labels;
}

/** Known to have neither lessons nor open tasks, so opening it shows nothing. */
function isEmptyDay(day: MonthDay) {
  const counts = props.openTasksOn(day.iso);
  return (
    props.hasLessonsOn(day.date) === false &&
    counts?.exams === 0 &&
    counts.assignments === 0
  );
}

/**
 * Visible labels below a date: the holiday's name on its first day in a row,
 * followed by its exams and open assignments.
 */
function dayLabelsOf(iso: string) {
  const holiday = holidaysByDate.value.get(iso);
  const labels = holiday?.isNamed
    ? [localizedName(holiday.holiday.name, locale.value)]
    : [];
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

// Smoothstep opacity stops avoid the Mach-band crease of a 2-stop linear fade.
const FADE_STOPS =
  'transparent 0px, rgb(0 0 0 / 0.04) 8px, rgb(0 0 0 / 0.16) 18px, rgb(0 0 0 / 0.42) 30px, rgb(0 0 0 / 0.74) 42px, rgb(0 0 0 / 0.94) 52px, black 62px';
const FADE_START_MASK = `linear-gradient(to right, ${FADE_STOPS})`;
const FADE_END_MASK = `linear-gradient(to left, ${FADE_STOPS})`;

/*
 * Days off next to each other share one band. Where a streak ends on a day,
 * it rounds off along the date's circle, half its size-10 out from the day's
 * middle; where it crosses a week boundary it reaches the row's edge with a
 * subtle corner; where a month breaks a week up it extends into the hidden
 * day and fades out smoothly.
 */
function holidayBandClass(iso: string) {
  const holiday = holidaysByDate.value.get(iso);
  return [
    holiday?.start === 'round'
      ? 'left-1/2 -ml-5 rounded-l-full'
      : holiday?.start === 'fade'
        ? '-left-3/4'
        : holiday?.start === 'cutoff'
          ? 'left-0 rounded-l-sm'
          : 'left-0',
    holiday?.end === 'round'
      ? 'right-1/2 -mr-5 rounded-r-full'
      : holiday?.end === 'fade'
        ? '-right-3/4'
        : holiday?.end === 'cutoff'
          ? 'right-0 rounded-r-sm'
          : 'right-0',
  ];
}

function holidayBandStyle(iso: string) {
  const holiday = holidaysByDate.value.get(iso);
  const mask =
    holiday?.start === 'fade'
      ? FADE_START_MASK
      : holiday?.end === 'fade'
        ? FADE_END_MASK
        : undefined;
  return mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined;
}

/** The A and B weeks by Monday, without weeks off, which schools need not count. */
const abWeeks = computed(
  () =>
    new Map(
      weeks.value.flatMap(({ monday, days }) => {
        const hasSchool = days.some(
          (day) =>
            day.inMonth && day.hasSchool && !holidaysByDate.value.has(day.iso),
        );
        const abWeek = hasSchool ? props.abWeekOf(monday) : null;
        return abWeek ? [[monday, abWeek] as const] : [];
      }),
    ),
);

/** The row turning into the day picker, which then shows a day picked. */
const pickedIn = (monday: string) =>
  props.stage?.row.monday === monday ? props.stage.picked : null;

/*
 * The days of the months around fill the row only while it stands in for
 * the day picker, which shows the whole week.
 */
const isShown = (day: MonthDay, monday: string) =>
  day.hasSchool && (day.inMonth || pickedIn(monday) !== null);
/** Fading in as part of the day picker, a day of another month is no button yet. */
const isOpenable = (day: MonthDay) => day.hasSchool && day.inMonth;

const isFilled = (day: MonthDay, monday: string) =>
  day.iso === (pickedIn(monday) ?? props.selectedDate ?? props.today);
</script>

<template>
  <section :data-month="month" class="pb-4">
    <h2
      data-month-block
      data-month-heading
      class="sticky top-(--month-sticky-top) z-2 py-2 text-xl font-bold text-on-ghost"
    >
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
      class="relative grid auto-cols-fr grid-flow-col py-2 select-none transition-colors ease-out not-first-of-type:border-t"
      :class="[
        pickedIn(week.monday) === null
          ? 'border-ghost-border duration-300 delay-150'
          : 'border-transparent duration-200',
        {
          'z-2': stage?.row.monday === week.monday,
          'transition-none! [&_*]:transition-none!':
            stage?.instant && stage.row.monday === week.monday,
        },
      ]"
    >
      <!-- In the gutter beside its dates, as calendars number their weeks. -->
      <span
        v-if="abWeeks.has(week.monday)"
        class="pointer-events-none absolute -left-4 top-5 w-4 text-center type-caption font-medium transition-opacity ease-out"
        :class="
          pickedIn(week.monday) !== null
            ? 'opacity-0 duration-150'
            : 'duration-250 delay-200'
        "
      >
        <span aria-hidden="true">{{ abWeeks.get(week.monday) }}</span>
        <span class="sr-only">{{
          t(`schedule.ab_weeks.options.${abWeeks.get(week.monday)}`)
        }}</span>
      </span>
      <button
        v-for="day in week.days"
        :key="day.iso"
        type="button"
        class="group relative flex flex-col items-center outline-none transition-opacity"
        :class="
          isShown(day, week.monday)
            ? 'duration-350 ease-settle'
            : 'pointer-events-none opacity-0 duration-200 ease-out'
        "
        :tabindex="isOpenable(day) ? undefined : -1"
        :aria-hidden="isOpenable(day) ? undefined : 'true'"
        :aria-label="dayLabel(day)"
        :aria-pressed="selectedDate ? day.iso === selectedDate : undefined"
        :aria-current="day.iso === today ? 'date' : undefined"
        @click="emit('select', day.iso, week.monday)"
      >
        <span class="relative flex w-full justify-center">
          <!-- Gone while the row stands in for the day picker, which marks
               no holidays. -->
          <span
            v-if="holidaysByDate.has(day.iso)"
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 bg-action transition-opacity ease-out"
            :class="[
              holidayBandClass(day.iso),
              pickedIn(week.monday) !== null
                ? 'opacity-0 duration-150'
                : 'duration-300 delay-150',
            ]"
            :style="holidayBandStyle(day.iso)"
          />
          <ScheduleDayCircle
            :label="dayNumberFormat.format(day.date)"
            :is-today="day.iso === today"
            :is-filled="isFilled(day, week.monday)"
            :on-action="
              holidaysByDate.has(day.iso) && pickedIn(week.monday) === null
            "
            :is-muted="pickedIn(week.monday) === null && isEmptyDay(day)"
          />
        </span>
        <!-- Room for both labels in every row, so rows keep one height and
             nothing moves once the tasks load. Gone with the band while the
             row stands in for the day picker. -->
        <span
          aria-hidden="true"
          class="mt-1 flex h-8 w-full flex-col items-center type-caption transition-opacity ease-out"
          :class="
            pickedIn(week.monday) !== null
              ? 'opacity-0 duration-150'
              : 'duration-250 delay-200'
          "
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
