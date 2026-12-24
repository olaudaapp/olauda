<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import type { Lesson } from '@/modules/schedule/types';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { slotRangeMinutes } from '@/modules/schedule/utils/slotTimes';
import {
  mondayOf,
  parseIsoDate,
  weekdayOf,
  weeksBetween,
} from '@/modules/schedule/utils/weekday';
import {
  dayLessonRows,
  type DayLessonRow,
} from '@/modules/home/utils/dayLessons';
import HomeSection from './HomeSection.vue';

const props = defineProps<{
  /** Today or tomorrow, as YYYY-MM-DD. */
  date: string;
  isToday: boolean;
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const groupId = useGroupPageId();
const { now, minutesToday, scheduleConfig, getDisplayName } = props.schedule;

const day = computed(() => weekdayOf(parseIsoDate(props.date)));

const minutesOf = ({ firstSlot, lastSlot }: DayLessonRow) =>
  slotRangeMinutes(scheduleConfig.value, day.value, firstSlot, lastSlot);

/** Of today, only what is still to come. */
const rows = computed(() => {
  const week =
    props.schedule.todayWeek.value +
    weeksBetween(mondayOf(now.value), mondayOf(parseIsoDate(props.date)));
  const takenCourseIds = new Set(
    user.value?.courses.map(({ courseId }) => courseId),
  );
  return dayLessonRows(
    props.schedule.scheduleOfWeek(week).groupedLessons,
    day.value,
    takenCourseIds,
  ).filter((row) => !props.isToday || minutesOf(row).end > minutesToday.value);
});

/** From the first lesson that takes place to the end of the last. */
const schoolHours = computed(() => {
  const held = rows.value.filter(({ lessons }) =>
    lessons.some(({ cancelled }) => !cancelled),
  );
  const [first, last] = [held[0], held.at(-1)];
  return first && last
    ? `${formatTimeOfDay(minutesOf(first).start)}–${formatTimeOfDay(minutesOf(last).end)}`
    : null;
});

const periodsOf = ({ firstSlot, lastSlot }: DayLessonRow) =>
  firstSlot === lastSlot ? `${firstSlot}` : `${firstSlot}–${lastSlot}`;

const isCancelled = ({ lessons }: DayLessonRow) =>
  lessons.every(({ cancelled }) => cancelled);

const isRoomChanged = ({ _original, room }: Lesson) =>
  !!_original && room !== _original.room;
</script>

<!-- A school day on one glance, its schedule changes included. -->
<template>
  <HomeSection
    v-if="rows.length > 0"
    :heading="
      isToday ? t('tasks.sections.today') : t('tasks.sections.tomorrow')
    "
    :detail="schoolHours"
    :to="{ name: 'group-schedule', params: { groupId }, query: { date } }"
  >
    <ol class="m-0 flex list-none flex-col p-0 max-md:-mx-4">
      <li v-for="row in rows" :key="row.firstSlot" class="flex">
        <RouterLink
          :to="scheduleLessonRoute(groupId, date, row.lessons[0]!.id)"
          class="flex min-w-0 flex-1 items-baseline gap-3 rounded-none px-4 py-2 text-base text-on-ghost transition-[background-color,scale] duration-(--duration-hover) ease-(--ease-hover) md:rounded-xl md:px-3 [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover press:scale-99"
        >
          <span
            class="w-8 shrink-0 whitespace-nowrap tabular-nums text-on-ghost-muted"
          >
            {{ periodsOf(row) }}
          </span>
          <span
            class="min-w-0 flex-1 truncate"
            :class="
              isCancelled(row)
                ? 'text-on-ghost-muted line-through'
                : 'font-medium'
            "
          >
            {{ [...new Set(row.lessons.map(getDisplayName))].join(', ') }}
          </span>
          <span v-if="isCancelled(row)" class="font-bold text-danger">
            {{ t('schedule.cancelled') }}
          </span>
          <template v-else-if="row.lessons.length === 1">
            <span
              v-for="lesson in row.lessons"
              :key="lesson.id"
              :class="
                isRoomChanged(lesson)
                  ? 'font-bold text-on-ghost'
                  : 'text-on-ghost-muted'
              "
              :title="
                isRoomChanged(lesson)
                  ? t('schedule.room_change', {
                      room: lesson.room ?? '?',
                      original: lesson._original?.room || '?',
                    })
                  : undefined
              "
            >
              {{ lesson.room }}
            </span>
          </template>
        </RouterLink>
      </li>
    </ol>
  </HomeSection>
</template>
