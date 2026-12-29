<script setup lang="ts">
import { computed, watch, type ComponentPublicInstance } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { haptic } from '@/common/utils/haptics';
import { RECAP_WEEKS_BACK } from '@/modules/recap/utils/recapDays';
import ScheduleDayCircle from '@/modules/schedule/components/ScheduleDayCircle.vue';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import {
  addDays,
  DAYS_PER_WEEK,
  isoDate,
  mondayOf,
  parseIsoDate,
  WEEKDAYS,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';

const props = defineProps<{
  /** The days picked, in order, as YYYY-MM-DD. */
  days: readonly string[];
  now: Date;
  /** Whether a date has school on its weekday; the others are left out. */
  hasSchoolOn: (date: string) => boolean;
  /** Whether a day can be picked: a school day that is over. */
  isAvailable: (date: string) => boolean;
}>();

const emit = defineEmits<{ toggle: [date: string] }>();

const { t, locale } = useI18n();
const { formatDayInitials } = useScheduleDisplay();

/** Swipes a week at a time like the schedule's days, up to this week. */
const firstMonday = addDays(
  mondayOf(props.now),
  -RECAP_WEEKS_BACK * DAYS_PER_WEEK,
);
const pager = useSchedulePager((page, direction) => {
  const beside = page + direction;
  return beside >= 0 && beside <= RECAP_WEEKS_BACK ? beside : null;
});
const { activePage, selectedPage, incomingPage, settling } = pager;

const pageOf = (date: string) =>
  weeksBetween(firstMonday, mondayOf(parseIsoDate(date)));

function showWeekOf(date: string) {
  const page = pageOf(date);
  if (page >= 0 && page <= RECAP_WEEKS_BACK) pager.showPage(page);
}
showWeekOf(props.days.at(-1) ?? isoDate(props.now));

// The day it opens on may take loading to find. Once the member picks days
// themself, the week stays under their finger.
let hasPicked = false;
watch(
  () => props.days.at(-1),
  (date) => {
    if (date && !hasPicked && !pager.hasPaged.value) showWeekOf(date);
  },
);

const bindTrack = (el: Element | ComponentPublicInstance | null) => {
  pager.trackRef.value = el instanceof HTMLElement ? el : null;
};

const dateOf = (page: number, day: number) =>
  addDays(firstMonday, page * DAYS_PER_WEEK + day - 1);

const schoolDaysOf = (page: number) =>
  WEEKDAYS.filter((day) => props.hasSchoolOn(isoDate(dateOf(page, day))));

const today = computed(() => isoDate(props.now));

const dayNumberFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { day: 'numeric' }),
);
const dayNameFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
);

const weeks = computed(() =>
  [...new Set([activePage.value, incomingPage.value ?? activePage.value])].map(
    (page) => ({
      page,
      days: schoolDaysOf(page).map((day) => {
        const date = dateOf(page, day);
        const iso = isoDate(date);
        return {
          iso,
          number: dayNumberFormat.value.format(date),
          name: dayNameFormat.value.format(date),
          isToday: iso === today.value,
          isAvailable: props.isAvailable(iso),
          isPicked: props.days.includes(iso),
        };
      }),
    }),
  ),
);

/** A week running into the next month names both, shortened to stay on one line. */
const monthLabel = computed(() => {
  const page = selectedPage.value;
  const start = dateOf(page, schoolDaysOf(page)[0] ?? 1);
  const end = dateOf(page, schoolDaysOf(page).at(-1) ?? DAYS_PER_WEEK);
  return new Intl.DateTimeFormat(locale.value, {
    month: start.getMonth() === end.getMonth() ? 'long' : 'short',
    year: 'numeric',
  }).formatRangeToParts(start, end);
});

function toggle(date: string) {
  hasPicked = true;
  haptic('selection');
  emit('toggle', date);
}
</script>

<!-- A week of school days, each of which can be picked on its own. -->
<template>
  <div role="group" class="flex flex-col">
    <div class="flex items-center justify-between gap-2">
      <span
        class="block text-base text-on-ghost first-letter:uppercase"
        aria-live="polite"
      >
        <span
          v-for="(part, index) in monthLabel"
          :key="index"
          :class="part.type === 'year' ? 'font-normal' : 'font-bold'"
          >{{ part.value }}</span
        >
      </span>
      <div class="-mr-2.5 flex">
        <BaseButton
          :icon="ChevronLeft"
          :aria-label="t('schedule.actions.previous_week')"
          :disabled="selectedPage === 0"
          @click="pager.goToPage(selectedPage - 1)"
        />
        <BaseButton
          :icon="ChevronRight"
          :aria-label="t('schedule.actions.next_week')"
          :disabled="selectedPage === RECAP_WEEKS_BACK"
          @click="pager.goToPage(selectedPage + 1)"
        />
      </div>
    </div>

    <div class="-mx-4 overflow-x-clip px-4">
      <div :ref="bindTrack" class="touch-pan-y">
        <div
          aria-hidden="true"
          class="grid auto-cols-fr grid-flow-col pb-1 select-none"
        >
          <span
            v-for="day in schoolDaysOf(selectedPage)"
            :key="day"
            class="text-center type-caption font-medium"
          >
            {{ formatDayInitials(day) }}
          </span>
        </div>

        <div class="relative">
          <div
            v-for="week in weeks"
            :key="week.page"
            class="grid w-full auto-cols-fr grid-flow-col select-none"
            :class="[
              week.page === activePage
                ? 'relative'
                : 'absolute inset-x-0 top-0',
              { 'transition-transform duration-300 ease-out': settling },
            ]"
            :style="pager.panelStyle(week.page)"
            @transitionend="pager.onPanelTransitionEnd"
          >
            <label
              v-for="day in week.days"
              :key="day.iso"
              class="group flex justify-center"
              :class="{ 'cursor-pointer': day.isAvailable }"
            >
              <input
                type="checkbox"
                class="sr-only"
                :checked="day.isPicked"
                :disabled="!day.isAvailable"
                :aria-label="day.name"
                :aria-current="day.isToday ? 'date' : undefined"
                @change="toggle(day.iso)"
              />
              <ScheduleDayCircle
                class="will-change-transform"
                :label="day.number"
                :is-today="day.isToday && day.isAvailable"
                :is-filled="day.isPicked"
                :is-muted="!day.isAvailable"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
