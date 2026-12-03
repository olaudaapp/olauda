<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { ChevronRight, CalendarDays } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import {
  lessonDisplayName,
  lessonsSlotRange,
} from '@/modules/schedule/utils/lesson';
import { useHolidayLabel } from '@/modules/schedule/composables/useHolidayLabel';
import { findUpcomingLesson } from '@/modules/schedule/utils/upcomingLesson';
import { pageOf, weekOfPage } from '@/modules/schedule/utils/schedulePages';
import type { Lesson } from '@/modules/schedule/types';
import ScheduleStartTimeColumn from '@/modules/schedule/components/ScheduleStartTimeColumn.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';
import ScheduleHolidayBlock from '@/modules/schedule/components/ScheduleHolidayBlock.vue';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const locale = i18n.locale;
const { user } = storeToRefs(useUserStore());
const { checkPermission } = useGroups();
const groupId = useGroupPageId();

const {
  lessons,
  effectiveLessons,
  loadingLessons,
  loadingSubs,
  lessonsLoadError,
  retrySchedule,
  schoolWeekSubstitutionsFailed,
  retrySubstitutions,
  scheduleConfig,
  groupedLessons,
  dayLayouts,
  days,
  now: scheduleNow,
  defaultPage,
  holidayOf,
} = useSchedule();

const { holidayLabel } = useHolidayLabel(scheduleNow, days);

/** The holiday on the day the schedule opens on, as the schedule shows it. */
const shownHoliday = computed(() => {
  const week = weekOfPage(defaultPage.value);
  const day = days[defaultPage.value - pageOf(week, 0)];
  const holiday = day === undefined ? undefined : holidayOf(day, week);
  return holiday ? holidayLabel(holiday) : null;
});

const now = ref(new Date());

let timerInterval: number | undefined;

onMounted(() => {
  timerInterval = window.setInterval(() => {
    now.value = new Date();
  }, 30000);
});

onUnmounted(() => {
  if (timerInterval) {
    clearInterval(timerInterval);
  }
});

const takenCourseIds = computed(
  () => new Set(user.value?.courses.map(({ courseId }) => courseId)),
);

const upcomingLesson = computed(() =>
  findUpcomingLesson(
    effectiveLessons.value,
    scheduleConfig.value,
    takenCourseIds.value,
    now.value,
  ),
);

const getDisplayName = (lesson: Lesson): string =>
  lessonDisplayName(lesson, t, te);

/*
 * The upcoming lesson as its day's phone schedule shows it: the whole cell it
 * shares with parallel courses, beside the time column of the rows it spans.
 */
const upcomingLessonPreview = computed(() => {
  const lesson = upcomingLesson.value;
  if (!lesson) return null;
  const group = groupedLessons.value.find(({ lessons: groupLessons }) =>
    groupLessons.includes(lesson),
  );
  const layout = dayLayouts.value.get(lesson.day);
  if (!group || !layout) return null;

  const { firstSlot, lastSlot } = lessonsSlotRange(group.lessons);
  const firstRow = layout.gridRowOfSlot(firstSlot);
  const lastRow = layout.gridRowOfSlot(lastSlot);
  const rowOffset = firstRow - 1;
  const rows = layout.rows
    .filter((row) => row.gridRow >= firstRow && row.gridRow <= lastRow)
    .map((row) => ({ ...row, gridRow: row.gridRow - rowOffset }));

  return {
    group,
    rows,
    style: {
      ...layout.groupStyle(group.lessons, 2),
      gridRow: `1 / ${rows.length + 1}`,
    },
  };
});

const scheduleChanges = computed(() => {
  const changes = effectiveLessons.value.filter((l) => {
    const orig = l._original;
    if (!orig) return false;
    return l.cancelled || l.isSubstitutedSubject || l.room !== orig.room;
  });

  return [...changes].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    return a.slot - b.slot;
  });
});

const formatDayName = (day: number): string => {
  const date = new Date(Date.UTC(2024, 0, day, 12));
  return new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(
    date,
  );
};

const hasLessons = computed(() => lessons.value && lessons.value.length > 0);
const canEditScheduleConfig = computed(() => checkPermission('edit_schedule'));

const loadingSchedule = computed(
  () => loadingLessons.value || loadingSubs.value,
);

const isScheduleVisible = computed(() => {
  if (loadingLessons.value || lessonsLoadError.value) return true;
  return hasLessons.value || canEditScheduleConfig.value;
});
</script>

<template>
  <div v-if="isScheduleVisible" class="flex flex-col">
    <BasePageHeader
      class="cursor-pointer"
      @click="
        $router.push({
          name: 'group-schedule',
          params: { groupId },
        })
      "
    >
      {{ t('schedule.title') }}
      <template v-if="hasLessons" #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div
      v-if="loadingSchedule || hasLessons"
      class="flex-1 flex flex-col gap-6 min-h-55"
    >
      <!-- Outside the schedule's grid, it stands as one cell of its own. -->
      <ScheduleHolidayBlock
        v-if="shownHoliday && !loadingSchedule"
        class="w-full max-w-192 mx-auto py-4!"
        grid-column="auto"
        v-bind="shownHoliday"
      />

      <div>
        <h3 class="mb-1!">
          {{ t('overview.schedule.next_lesson') }}
        </h3>

        <div class="relative">
          <div
            v-if="loadingSchedule"
            class="h-20 bg-surface-highlight rounded-xl animate-pulse max-w-192 mx-auto"
          ></div>

          <template v-else>
            <div
              v-if="upcomingLessonPreview"
              class="grid grid-cols-[2.5rem_1fr] gap-2 w-full max-w-192 mx-auto"
            >
              <ScheduleStartTimeColumn :rows="upcomingLessonPreview.rows" />

              <ScheduleLessonGroup
                :group="upcomingLessonPreview.group.lessons"
                :get-display-name="getDisplayName"
                :style="upcomingLessonPreview.style"
              />
            </div>

            <div v-else class="p-4 text-center text-xs text-on-ghost-muted">
              {{ t('overview.schedule.no_more_lessons') }}
            </div>
          </template>
        </div>
      </div>

      <div class="flex-1 flex flex-col">
        <h3 class="mb-1!">
          {{ t('schedule.changes.title') }}
        </h3>

        <div class="relative flex-1 flex flex-col">
          <div
            v-if="loadingSchedule"
            class="h-16 w-full max-w-192 mx-auto bg-surface-highlight rounded-xl animate-pulse"
          ></div>

          <template v-else>
            <div
              v-if="scheduleChanges.length > 0"
              class="flex flex-col w-full max-w-192 mx-auto"
            >
              <div
                v-for="(change, index) in scheduleChanges"
                :key="change.id"
                class="flex max-sm:flex-col sm:items-center sm:justify-between sm:gap-3 py-3"
                :class="
                  index !== scheduleChanges.length - 1
                    ? 'border-b border-ghost-border'
                    : ''
                "
              >
                <div class="min-w-0">
                  <span class="text-base text-on-ghost font-medium">
                    {{
                      t('schedule.period', {
                        slot: change.slot,
                      })
                    }}
                    {{ getDisplayName(change) }},
                    {{ formatDayName(change.day) }}
                  </span>
                </div>

                <i18n-t
                  v-if="change.room !== change._original?.room"
                  keypath="schedule.room_change"
                  tag="span"
                  class="text-on-ghost-muted block"
                >
                  <template #room>
                    <strong>{{ change.room }}</strong>
                  </template>

                  <template #original>
                    {{ change._original?.room || '?' }}
                  </template>
                </i18n-t>

                <span v-if="change.cancelled" class="font-bold text-danger">
                  {{ t('schedule.cancelled') }}
                </span>
              </div>
            </div>

            <BaseLoadError
              v-else-if="schoolWeekSubstitutionsFailed"
              class="w-full max-w-192 mx-auto"
              @retry="retrySubstitutions"
            >
              {{ t('schedule.errors.load_changes') }}
            </BaseLoadError>

            <div
              v-else
              class="flex-1 flex items-center justify-center p-4 text-center text-xs text-on-ghost-muted"
            >
              {{ t('overview.schedule.no_changes') }}
            </div>
          </template>
        </div>
      </div>
    </div>

    <BaseLoadError
      v-else-if="lessonsLoadError"
      class="w-full max-w-192 mx-auto"
      @retry="retrySchedule"
    >
      {{ t('schedule.errors.load') }}
    </BaseLoadError>

    <div
      v-else-if="canEditScheduleConfig"
      class="flex-1 flex items-center justify-center p-6 min-h-55"
    >
      <BaseEmptyState
        :primary-action="
          () =>
            $router.push({
              name: 'group-admin',
              params: { groupId, tab: 'schedule' },
            })
        "
        :icon="CalendarDays"
      >
        <template #message>{{ t('overview.schedule.empty') }}</template>
        <template #primary-action-label>{{
          t('schedule.actions.set_up')
        }}</template>
      </BaseEmptyState>
    </div>
  </div>
</template>
