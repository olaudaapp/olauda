<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { ChevronRight, CalendarDays } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useScheduleLessonChange } from '@/modules/schedule/composables/useScheduleLessonChange';
import { useHolidayLabel } from '@/modules/schedule/composables/useHolidayLabel';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';
import { lessonRowsOf } from '@/modules/schedule/utils/layout';
import { findUpcomingLesson } from '@/modules/schedule/utils/upcomingLesson';
import { pageOf, weekOfPage } from '@/modules/schedule/utils/schedulePages';
import { lessonMinutes } from '@/modules/schedule/utils/slotTimes';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import type { Lesson } from '@/modules/schedule/types';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';
import ScheduleHolidayBlock from '@/modules/schedule/components/ScheduleHolidayBlock.vue';
import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';

const props = defineProps<{
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t } = useI18n();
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
  scheduleConfig,
  groupedLessons,
  dayLayouts,
  days,
  now: scheduleNow,
  defaultPage,
  dateOfPage,
  holidayOf,
  substitutionsLoadedFor,
  getDisplayName,
} = props.schedule;

const { holidayLabel } = useHolidayLabel(scheduleNow, days);

const schoolWeek = computed(() => weekOfPage(defaultPage.value));

/** The holiday on the day the schedule opens on, as the schedule shows it. */
const shownHoliday = computed(() => {
  const day = days[defaultPage.value - pageOf(schoolWeek.value, 0)];
  const holiday =
    day === undefined ? undefined : holidayOf(day, schoolWeek.value);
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

const dateIn = (week: number, lesson: Lesson) =>
  dateOfPage(pageOf(week, days.indexOf(lesson.day)));

/** Past the school week's last lesson, the first one comes round again the week after. */
const upcomingWeek = computed(() => {
  const lesson = upcomingLesson.value;
  if (!lesson) return schoolWeek.value;
  const start = dateIn(schoolWeek.value, lesson);
  start.setMinutes(lessonMinutes(scheduleConfig.value, lesson).start);
  return start > now.value ? schoolWeek.value : schoolWeek.value + 1;
});

const lessonRoute = (lesson: Lesson) =>
  scheduleLessonRoute(
    groupId,
    isoDate(dateIn(upcomingWeek.value, lesson)),
    lesson.id,
  );

/*
 * The upcoming lesson as its day's schedule shows it: the whole cell it
 * shares with parallel courses, beside one label for all the periods it spans
 * and the time the first of them starts.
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
  const firstRow = lessonRowsOf(layout).find(({ slot }) => slot === firstSlot);

  return {
    group,
    periods:
      firstSlot === lastSlot ? `${firstSlot}` : `${firstSlot}–${lastSlot}`,
    startTime: firstRow?.startTime,
    style: { ...layout.groupStyle(group.lessons, 2), gridRow: '1' },
  };
});

// Held, the lesson opens its change form, as it does in the schedule.
const canManageScheduleChanges = computed(() =>
  checkPermission('manage_schedule_changes'),
);

const changingLesson = ref<Lesson | null>(null);
const {
  weekStart: changingWeekStart,
  scheduledLesson: changingScheduledLesson,
  scheduledDayHeading: changingDayHeading,
  existingChange: changingExistingChange,
} = useScheduleLessonChange(props.schedule, changingLesson, upcomingWeek);

/** As in the schedule, only once the week's changes are known. */
function changeLesson(lesson: Lesson) {
  if (!substitutionsLoadedFor(upcomingWeek.value)) return;
  changingLesson.value = lesson;
}

const hasLessons = computed(() => lessons.value.length > 0);
const canEditScheduleConfig = computed(() => checkPermission('edit_schedule'));

const loadingSchedule = computed(
  () => loadingLessons.value || loadingSubs.value,
);

// Members who cannot set up a schedule see the section only once one has
// loaded, so it never shows up and then vanishes for a group without one.
const isVisible = computed(
  () => hasLessons.value || canEditScheduleConfig.value,
);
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
      {{ t('overview.schedule.next_lesson') }}
      <template v-if="hasLessons" #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div
      v-if="loadingSchedule || hasLessons"
      class="flex flex-col gap-6 w-full max-w-192 mx-auto"
    >
      <!-- Outside the schedule's grid, it stands as one cell of its own. -->
      <ScheduleHolidayBlock
        v-if="shownHoliday && !loadingSchedule"
        class="w-full py-4!"
        grid-column="auto"
        v-bind="shownHoliday"
      />

      <div
        v-if="loadingSchedule"
        class="h-20 bg-surface-highlight rounded-xl animate-pulse"
      ></div>

      <div
        v-else-if="upcomingLessonPreview"
        class="grid grid-cols-[minmax(2.5rem,auto)_1fr] gap-2 w-full"
      >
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
          :lesson-route="lessonRoute"
          :has-context-menu="canManageScheduleChanges"
          :style="upcomingLessonPreview.style"
          @contextmenu-lesson="changeLesson"
        />
      </div>

      <div v-else class="p-4 text-center text-xs text-on-ghost-muted">
        {{ t('overview.schedule.no_more_lessons') }}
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

    <ScheduleChangeModal
      v-if="canManageScheduleChanges"
      :lesson="changingScheduledLesson"
      :change="changingExistingChange"
      :week-start="changingWeekStart"
      :day-label="changingDayHeading"
      @close="changingLesson = null"
      @saved="changingLesson = null"
    />
  </div>
</template>
