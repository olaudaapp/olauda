<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { ChevronRight } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useScheduleLessonMenu } from '@/modules/schedule/composables/useScheduleLessonMenu';
import { useHolidayLabel } from '@/modules/schedule/composables/useHolidayLabel';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';
import { lessonRowsOf } from '@/modules/schedule/utils/layout';
import { findUpcomingLesson } from '@/modules/schedule/utils/upcomingLesson';
import { pageOf, weekOfPage } from '@/modules/schedule/utils/schedulePages';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import type { Lesson } from '@/modules/schedule/types';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';
import ScheduleEmptyState from '@/modules/schedule/components/ScheduleEmptyState.vue';
import ScheduleHolidayBlock from '@/modules/schedule/components/ScheduleHolidayBlock.vue';
import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';
import ScheduleLessonMenu from '@/modules/schedule/components/ScheduleLessonMenu.vue';

const props = defineProps<{
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const { checkPermission } = useGroups();
const groupId = useGroupPageId();

const {
  lessons,
  hiddenLessonCount,
  loadingLessons,
  loadingSubs,
  lessonsLoadError,
  retrySchedule,
  scheduleConfig,
  scheduleOfWeek,
  todayWeek,
  days,
  now,
  defaultPage,
  dateOfPage,
  holidayOf,
  formatDayName,
  getDisplayName,
} = props.schedule;

const { holidayLabel } = useHolidayLabel(now, days);

const schoolWeek = computed(() => weekOfPage(defaultPage.value));

/** The holiday on the day the schedule opens on, as the schedule shows it. */
const shownHoliday = computed(() => {
  const day = days[defaultPage.value - pageOf(schoolWeek.value, 0)];
  const holiday =
    day === undefined ? undefined : holidayOf(day, schoolWeek.value);
  return holiday ? holidayLabel(holiday) : null;
});

const takenCourseIds = computed(
  () => new Set(user.value?.courses.map(({ courseId }) => courseId)),
);

const upcoming = computed(() =>
  findUpcomingLesson(
    [todayWeek.value, todayWeek.value + 1].map((week) => ({
      week,
      monday: dateOfPage(pageOf(week, 0)),
      lessons: scheduleOfWeek(week).effectiveLessons,
    })),
    scheduleConfig.value,
    takenCourseIds.value,
    now.value,
  ),
);

/*
 * The upcoming lesson as its day's schedule shows it: the whole cell it
 * shares with parallel courses, beside one label for all the periods it spans
 * and the time the first of them starts.
 */
const upcomingLessonPreview = computed(() => {
  if (!upcoming.value) return null;
  const { lesson, week, date } = upcoming.value;
  const { groupedLessons, dayLayouts } = scheduleOfWeek(week);
  const group = groupedLessons.find(({ lessons: groupLessons }) =>
    groupLessons.includes(lesson),
  );
  const layout = dayLayouts.get(lesson.day);
  if (!group || !layout) return null;

  const { firstSlot, lastSlot } = lessonsSlotRange(group.lessons);
  const firstRow = lessonRowsOf(layout).find(({ slot }) => slot === firstSlot);
  const isToday = isoDate(date) === isoDate(now.value);

  return {
    group,
    week,
    dayName: isToday ? null : formatDayName(lesson.day),
    lessonRoute: (groupLesson: Lesson) =>
      scheduleLessonRoute(groupId, isoDate(date), groupLesson.id),
    periods:
      firstSlot === lastSlot ? `${firstSlot}` : `${firstSlot}–${lastSlot}`,
    startTime: firstRow?.startTime,
    style: { ...layout.groupStyle(group.lessons, 2), gridRow: '1' },
  };
});

// Held, the lesson opens its menu, as it does in the schedule.
const {
  hasLessonMenu,
  openLessonMenu,
  closeLessonMenu,
  onLessonMenuAction,
  menuProps: lessonMenuProps,
  canManageScheduleChanges,
  changeProps: lessonChangeProps,
  closeChange,
} = useScheduleLessonMenu(props.schedule);

const hasSchedule = computed(
  () => lessons.value.length > 0 || hiddenLessonCount.value > 0,
);
const canEditScheduleConfig = computed(() => checkPermission('edit_schedule'));

const loadingSchedule = computed(
  () => loadingLessons.value || loadingSubs.value,
);

// Waits for the schedule to load, so the section never shows up and then
// vanishes, whether for a group without a schedule or during the holidays.
const isVisible = computed(() => {
  if (loadingSchedule.value) return false;
  if (hasSchedule.value) return upcomingLessonPreview.value !== null;
  return canEditScheduleConfig.value;
});
</script>

<template>
  <div v-if="isVisible" class="flex flex-col">
    <BasePageHeader
      class="cursor-pointer"
      @click="
        $router.push({
          name: 'group-schedule',
          params: { groupId },
        })
      "
    >
      {{ hasSchedule ? t('home.schedule.next_lesson') : t('schedule.title') }}
      <span
        v-if="upcomingLessonPreview?.dayName"
        class="font-medium text-on-ghost-muted"
      >
        {{ upcomingLessonPreview.dayName }}
      </span>
      <template v-if="hasSchedule" #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div
      v-if="upcomingLessonPreview"
      class="flex flex-col gap-6 w-full max-w-192 mx-auto"
    >
      <!-- Outside the schedule's grid, it stands as one cell of its own. -->
      <ScheduleHolidayBlock
        v-if="shownHoliday"
        class="w-full py-4!"
        grid-column="auto"
        v-bind="shownHoliday"
      />

      <div class="grid grid-cols-[minmax(2.5rem,auto)_1fr] gap-2 w-full">
        <div
          class="flex flex-col justify-center items-center min-h-14.5 text-on-ghost-muted whitespace-nowrap [grid-column:1] [grid-row:1]"
        >
          <span class="font-bold text-lg tracking-wider text-on-ghost">
            {{ upcomingLessonPreview.periods }}
          </span>
          <span class="text-xs tabular-nums">
            {{ upcomingLessonPreview.startTime }}
          </span>
        </div>

        <ScheduleLessonGroup
          :group="upcomingLessonPreview.group.lessons"
          :get-display-name="getDisplayName"
          :lesson-route="upcomingLessonPreview.lessonRoute"
          :has-context-menu="hasLessonMenu"
          :style="upcomingLessonPreview.style"
          @contextmenu-lesson="
            (lesson, event) =>
              upcomingLessonPreview &&
              openLessonMenu(lesson, upcomingLessonPreview.week, event)
          "
        />
      </div>
    </div>

    <BaseLoadError
      v-else-if="lessonsLoadError"
      class="w-full max-w-192 mx-auto"
      @retry="retrySchedule"
    >
      {{ t('schedule.errors.load') }}
    </BaseLoadError>

    <ScheduleEmptyState
      v-else-if="canEditScheduleConfig"
      class="max-w-192 mx-auto py-4!"
    />

    <ScheduleLessonMenu
      v-bind="lessonMenuProps"
      @action="onLessonMenuAction"
      @close="closeLessonMenu"
    />

    <ScheduleChangeModal
      v-if="canManageScheduleChanges"
      v-bind="lessonChangeProps"
      @close="closeChange"
      @saved="closeChange"
    />
  </div>
</template>
