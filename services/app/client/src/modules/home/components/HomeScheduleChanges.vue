<script setup lang="ts">
import { computed } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { lessonLastSlot, lessonSpan } from '@/modules/schedule/utils/lesson';
import {
  replacedDetails,
  upcomingChanges,
} from '@/modules/schedule/utils/scheduleChanges';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import type { Lesson } from '@/modules/schedule/types';
import HomeSection from './HomeSection.vue';

const props = defineProps<{
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();

const {
  effectiveLessons,
  now,
  timesOf,
  schoolWeek,
  weekStartOf,
  dateOf: dateOfDay,
  getDisplayName,
  formatDayName,
} = props.schedule;

/** Earliest first, so the first one is where the schedule opens. */
const changes = computed(() =>
  upcomingChanges(
    effectiveLessons.value,
    (day) => timesOf(day, schoolWeek.value),
    weekStartOf(schoolWeek.value),
    now.value,
  ),
);

const dateOf = (lesson: Lesson) =>
  isoDate(dateOfDay(lesson.day, schoolWeek.value));

const periodLabel = (lesson: Lesson) => {
  const span = lessonSpan(lesson);
  if (span === 1) return t('schedule.period', { slot: lesson.slot });
  const last = lessonLastSlot(lesson);
  if (span === 2) {
    return t('schedule.double_period', { first: lesson.slot, last });
  }
  return t('schedule.periods', { first: lesson.slot, last });
};

const replacedBy = (lesson: Lesson) =>
  replacedDetails(lesson, lesson._original ?? lesson, [
    getDisplayName,
    ({ day }) => formatDayName(day),
    periodLabel,
  ]);

const scheduleRoute = computed(() => {
  const [earliest] = changes.value;
  return {
    name: 'group-schedule',
    params: { groupId },
    query: earliest ? { date: dateOf(earliest) } : {},
  };
});
</script>

<template>
  <HomeSection
    v-if="changes.length > 0"
    :heading="t('schedule.changes.title')"
    :to="scheduleRoute"
  >
    <div class="row-bleed">
      <template v-for="(change, index) in changes" :key="change.id">
        <div v-if="index > 0" class="separator-row"></div>
        <RouterLink
          :to="scheduleLessonRoute(groupId, dateOf(change), change.id)"
          class="flex max-sm:flex-col sm:items-center sm:justify-between sm:gap-3 row-link py-3 text-on-ghost"
        >
          <span class="min-w-0 text-base text-on-ghost font-medium">
            {{ periodLabel(change) }}
            {{ getDisplayName(change) }},
            {{ formatDayName(change.day) }}
          </span>

          <span v-if="change.cancelled" class="font-bold text-danger">
            {{ t('schedule.cancelled') }}
          </span>

          <span
            v-else
            class="flex flex-wrap gap-x-3 text-on-ghost-muted sm:justify-end"
          >
            <I18nT
              v-if="change.room !== change._original?.room"
              keypath="schedule.room_change"
              tag="span"
            >
              <template #room>
                <strong>{{ change.room }}</strong>
              </template>

              <template #original>
                {{ change._original?.room || '?' }}
              </template>
            </I18nT>

            <span v-if="replacedBy(change)">
              {{
                t('schedule.changes.instead_of', {
                  original: replacedBy(change),
                })
              }}
            </span>
          </span>
        </RouterLink>
      </template>
    </div>
  </HomeSection>
</template>
