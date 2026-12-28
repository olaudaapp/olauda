<script setup lang="ts">
import { computed, markRaw, ref, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import {
  ArrowLeftRight,
  CalendarOff,
  CalendarSync,
  Clock,
  Columns2,
  Table,
} from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  groupScheduleSettingsRoute,
  groupScheduleSetupRoute,
  type ScheduleSettingsPage,
} from '@/modules/groups/utils/routes';
import ScheduleEmptyState from '@/modules/schedule/components/ScheduleEmptyState.vue';
import { timetableQuery } from '@/modules/schedule/utils/scheduleQueries';
import GroupSettingsScheduleAbWeeks from './GroupSettingsScheduleAbWeeks.vue';
import GroupSettingsScheduleCalendar from './GroupSettingsScheduleCalendar.vue';
import GroupSettingsScheduleChanges from './GroupSettingsScheduleChanges.vue';
import GroupSettingsScheduleConfig from './GroupSettingsScheduleConfig.vue';
import GroupSettingsScheduleDaysOff from './GroupSettingsScheduleDaysOff.vue';
import GroupSettingsScheduleLessons from './GroupSettingsScheduleLessons.vue';
import GroupSettingsScheduleSchoolDays from './GroupSettingsScheduleSchoolDays.vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
const { checkPermission } = useGroups();

const timetable = useQuery(timetableQuery(groupId));
/** Without A and B weeks, only who can turn them on is told about them. */
const showsAbWeeks = computed(
  () => checkPermission('edit_schedule') || !!timetable.data.value?.abWeeks,
);

const pages = computed<
  {
    id: ScheduleSettingsPage;
    label: string;
    icon: Component;
    content: Component;
  }[]
>(() => [
  {
    id: 'lessons',
    label: t('schedule.editor.lessons'),
    icon: markRaw(Table),
    content: markRaw(GroupSettingsScheduleLessons),
  },
  {
    id: 'setup',
    label: t('schedule.config.title'),
    icon: markRaw(Clock),
    content: markRaw(GroupSettingsScheduleConfig),
  },
  ...(showsAbWeeks.value
    ? [
        {
          id: 'ab-weeks' as const,
          label: t('schedule.ab_weeks.title'),
          icon: markRaw(Columns2),
          content: markRaw(GroupSettingsScheduleAbWeeks),
        },
      ]
    : []),
  {
    id: 'changes',
    label: t('schedule.changes.title'),
    icon: markRaw(ArrowLeftRight),
    content: markRaw(GroupSettingsScheduleChanges),
  },
  {
    id: 'days-off',
    label: t('schedule.days_off.title'),
    icon: markRaw(CalendarOff),
    content: markRaw(GroupSettingsScheduleDaysOff),
  },
  {
    id: 'calendar',
    label: t('schedule.calendar_feed.title'),
    icon: markRaw(CalendarSync),
    content: markRaw(GroupSettingsScheduleCalendar),
  },
]);

// Its own instance per page, so a pane sliding away keeps showing its page.
const shownPageId = route.params.subTab;
const shownPage = computed(() =>
  pages.value.find(({ id }) => id === shownPageId),
);

/** The months show days off with or without lessons between them. */
const needsSchedule = shownPageId !== 'days-off';

/**
 * No other page makes sense before the schedule is set up, so they give way to
 * the setup. Decided once, as the settings open: lessons deleted here leave
 * the page where it is.
 */
const hasSchedule = ref<boolean | undefined>(needsSchedule ? undefined : true);
watch(
  [timetable.data, timetable.isFetching, timetable.isLoadingError],
  ([data, isFetching, isLoadingError]) => {
    if (hasSchedule.value !== undefined) return;
    // The pages report a failed load themselves.
    if (isLoadingError || data?.lessons.length) hasSchedule.value = true;
    // An empty schedule from the cache may have been set up since.
    else if (data && !isFetching) hasSchedule.value = false;

    if (hasSchedule.value === false && checkPermission('edit_schedule')) {
      void router.replace(groupScheduleSetupRoute(groupId));
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="hasSchedule === undefined" class="flex justify-center p-8">
    <BaseSpinner />
  </div>

  <ScheduleEmptyState v-else-if="!hasSchedule" class="flex-1" />

  <component :is="shownPage.content" v-else-if="shownPage" />

  <div v-else class="flex w-full flex-col">
    <div class="flex flex-col -mx-6">
      <BaseList
        v-for="(page, index) in pages"
        :key="page.id"
        :separator="index !== pages.length - 1"
        :to="groupScheduleSettingsRoute(groupId, page.id)"
      >
        <template #icon>
          <component :is="page.icon" :size="20" :stroke-width="1.8" />
        </template>
        <template #label>{{ page.label }}</template>
      </BaseList>
    </div>

    <GroupSettingsScheduleSchoolDays class="mt-8" />
  </div>
</template>
