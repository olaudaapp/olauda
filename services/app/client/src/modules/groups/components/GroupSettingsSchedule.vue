<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  groupScheduleSettingsRoute,
  groupScheduleSetupRoute,
  type ScheduleSettingsPage,
} from '@/modules/groups/utils/routes';
import {
  SCHEDULE_SETTINGS_PAGES,
  settingsPageLabel,
} from '@/modules/groups/utils/settingsPages';
import ScheduleEmptyState from '@/modules/schedule/components/ScheduleEmptyState.vue';
import { wholeScheduleQuery } from '@/modules/schedule/utils/scheduleQueries';
import { timetableOn } from '@/modules/schedule/utils/timetables';
import { isoDate } from '@/common/utils/isoDate';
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
const { activeGroup, checkPermission } = useGroups();

const schedule = useQuery(wholeScheduleQuery(groupId));
/** Without A and B weeks, only who can turn them on is told about them. */
const showsAbWeeks = computed(
  () =>
    checkPermission('edit_schedule') ||
    (!!schedule.data.value &&
      timetableOn(schedule.data.value, isoDate(new Date())).hasAbWeeks),
);

const pages = computed(() =>
  SCHEDULE_SETTINGS_PAGES.filter(
    ({ subTab }) => subTab !== 'ab-weeks' || showsAbWeeks.value,
  ),
);

const PAGE_CONTENT: Record<ScheduleSettingsPage, Component> = {
  lessons: GroupSettingsScheduleLessons,
  setup: GroupSettingsScheduleConfig,
  'ab-weeks': GroupSettingsScheduleAbWeeks,
  changes: GroupSettingsScheduleChanges,
  'days-off': GroupSettingsScheduleDaysOff,
  calendar: GroupSettingsScheduleCalendar,
};

// Its own instance per page, so a pane sliding away keeps showing its page.
const shownPageId = route.params.subTab;
const shownPage = computed(() =>
  pages.value.find(({ subTab }) => subTab === shownPageId),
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
  [schedule.data, schedule.isFetching, schedule.isLoadingError],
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
  <BaseLoading v-if="hasSchedule === undefined" />

  <ScheduleEmptyState v-else-if="!hasSchedule" class="flex-1" />

  <component :is="PAGE_CONTENT[shownPage.subTab]" v-else-if="shownPage" />

  <div v-else class="flex w-full flex-col">
    <div class="list-bleed">
      <BaseList
        v-for="(page, index) in pages"
        :key="page.subTab"
        :icon="page.icon"
        :label="t(settingsPageLabel(page, activeGroup))"
        :separator="index !== pages.length - 1"
        :to="groupScheduleSettingsRoute(groupId, page.subTab)"
      />
    </div>

    <GroupSettingsScheduleSchoolDays class="mt-8" />
  </div>
</template>
