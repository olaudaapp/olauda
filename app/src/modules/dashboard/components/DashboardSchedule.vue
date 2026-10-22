<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { ChevronRight, CalendarDays } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { lessonDisplayName } from '@/modules/schedule/utils/lesson';
import {
  lessonMinutes,
  formatMinuteRange,
} from '@/modules/schedule/utils/slotTimes';
import { findUpcomingLesson } from '@/modules/schedule/utils/upcomingLesson';
import type { Lesson } from '@/modules/schedule/types';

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
} = useSchedule();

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

const formatDayName = (day: number): string => {
  const date = new Date(Date.UTC(2024, 0, day, 12));
  return new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(
    date,
  );
};

/** The next lesson as a card: its subject, when it takes place and in which room. */
const upcomingLessonCard = computed(() => {
  const lesson = upcomingLesson.value;
  if (!lesson) return null;

  const { start, end } = lessonMinutes(scheduleConfig.value, lesson);
  return {
    name: lessonDisplayName(lesson, t, te),
    when: t('dashboard.schedule.lesson_time', {
      day: formatDayName(lesson.day),
      time: formatMinuteRange({ start, end }),
    }),
    room: lesson.room,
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

const getDisplayName = (lesson: Lesson): string =>
  lessonDisplayName(lesson, t, te);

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
      class="flex flex-col gap-4 w-full max-w-192 mx-auto"
    >
      <div
        v-if="loadingSchedule"
        class="h-20 bg-surface-highlight rounded-xl animate-pulse"
      ></div>

      <div
        v-else-if="upcomingLessonCard"
        class="flex flex-col gap-1 rounded-xl bg-surface-highlight p-4"
      >
        <span class="text-sm text-on-ghost-muted">
          {{ t('dashboard.schedule.next_lesson') }}
        </span>
        <span class="text-lg font-bold text-on-ghost">
          {{ upcomingLessonCard.name }}
        </span>
        <span class="text-sm text-on-ghost-muted">
          {{ upcomingLessonCard.when }}
          <template v-if="upcomingLessonCard.room">
            ·
            {{
              t('dashboard.schedule.room', { room: upcomingLessonCard.room })
            }}
          </template>
        </span>
      </div>

      <div v-else class="p-4 text-center text-xs text-on-ghost-muted">
        {{ t('dashboard.schedule.no_more_lessons') }}
      </div>

      <div v-if="!loadingSchedule" class="flex flex-col">
        <h3 class="mb-1!">
          {{ t('schedule.changes.title') }}
        </h3>

        <div v-if="scheduleChanges.length > 0" class="flex flex-col">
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
          @retry="retrySubstitutions"
        >
          {{ t('schedule.errors.load_changes') }}
        </BaseLoadError>

        <div v-else class="p-4 text-center text-xs text-on-ghost-muted">
          {{ t('dashboard.schedule.no_changes') }}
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
        <template #message>{{ t('dashboard.schedule.empty') }}</template>
        <template #primary-action-label>{{
          t('schedule.actions.set_up')
        }}</template>
      </BaseEmptyState>
    </div>
  </div>
</template>
