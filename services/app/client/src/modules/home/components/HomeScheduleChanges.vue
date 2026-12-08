<script setup lang="ts">
import { computed } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { ChevronRight } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { lessonLastSlot, lessonSpan } from '@/modules/schedule/utils/lesson';
import { pageOf, weekOfPage } from '@/modules/schedule/utils/schedulePages';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import type { Lesson } from '@/modules/schedule/types';

const props = defineProps<{
  schedule: ReturnType<typeof useSchedule>;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();

const {
  effectiveLessons,
  days,
  defaultPage,
  dateOfPage,
  getDisplayName,
  formatDayName,
} = props.schedule;

/** The week a glance at the schedule is about, whose lessons are listed. */
const schoolWeek = computed(() => weekOfPage(defaultPage.value));

/** Earliest first, so the first one is where the schedule opens. */
const changes = computed(() =>
  effectiveLessons.value
    .filter(({ _original, cancelled, isSubstitutedSubject, room }) => {
      if (!_original) return false;
      return cancelled || isSubstitutedSubject || room !== _original.room;
    })
    .sort((a, b) => a.day - b.day || a.slot - b.slot),
);

const dateOf = (lesson: Lesson) =>
  isoDate(dateOfPage(pageOf(schoolWeek.value, days.indexOf(lesson.day))));

const periodLabel = (lesson: Lesson) => {
  const span = lessonSpan(lesson);
  if (span === 1) return t('schedule.period', { slot: lesson.slot });
  const last = lessonLastSlot(lesson);
  if (span === 2) {
    return t('schedule.double_period', { first: lesson.slot, last });
  }
  return t('schedule.periods', { first: lesson.slot, last });
};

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
  <div v-if="changes.length > 0" class="flex flex-col">
    <BasePageHeader
      class="mb-2! cursor-pointer"
      @click="$router.push(scheduleRoute)"
    >
      {{ t('schedule.changes.title') }}
      <template #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div class="flex flex-col w-full max-w-192 mx-auto">
      <div class="flex flex-col max-md:-mx-4">
        <template v-for="(change, index) in changes" :key="change.id">
          <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
          <RouterLink
            v-wave
            :to="scheduleLessonRoute(groupId, dateOf(change), change.id)"
            class="flex max-sm:flex-col sm:items-center sm:justify-between sm:gap-3 rounded-none md:rounded-xl px-4 py-3 text-on-ghost outline-none transition-[background-color] duration-(--duration-hover) ease-(--ease-hover) [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover focus-visible:shadow-focus-ring"
          >
            <span class="min-w-0 text-base text-on-ghost font-medium">
              {{ periodLabel(change) }}
              {{ getDisplayName(change) }},
              {{ formatDayName(change.day) }}
            </span>

            <I18nT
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
            </I18nT>

            <span v-if="change.cancelled" class="font-bold text-danger">
              {{ t('schedule.cancelled') }}
            </span>
          </RouterLink>
        </template>
      </div>
    </div>
  </div>
</template>
