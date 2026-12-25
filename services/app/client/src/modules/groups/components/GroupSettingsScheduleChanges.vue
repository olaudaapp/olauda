<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useNow } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { CalendarDays, ListFilter } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroupScheduleChanges } from '@/modules/groups/composables/useGroupScheduleChanges';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { isoDate, parseIsoDate } from '@/modules/schedule/utils/weekday';
import {
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { useQuery } from '@tanstack/vue-query';
import { rankByQuery } from '@/common/utils/searchRank';
import {
  changeKinds,
  changeRanges,
  scheduleChangeDays,
  scheduleChangeRows,
} from '@/modules/groups/utils/scheduleChangeDays';
import ScheduleChangeModal from '@/modules/schedule/components/ScheduleChangeModal.vue';
import GroupSettingsScheduleChange from './GroupSettingsScheduleChange.vue';

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);
const {
  changes,
  loadingChanges,
  changesLoadFailed,
  loadChanges,
  deleteChange,
} = useGroupScheduleChanges();
const { lessons, loadingLessons, lessonsLoadFailed, loadLessons } =
  useGroupScheduleAdmin();
const { checkPermission } = useGroups();
const { data: subjects } = useQuery(subjectsQuery(useGroupPageId()));
const { getDisplayName } = useScheduleDisplay();
const canManage = computed(() => checkPermission('manage_schedule_changes'));
const now = useNow({ interval: 60_000 });
const today = computed(() => isoDate(now.value));
const dateFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
);
const range = ref('all');
const kind = ref('all');
const search = ref('');
const ranges = computed(() =>
  changeRanges.map((value) => ({
    value,
    label: t(`schedule.changes.range.options.${value}`),
  })),
);
const kinds = computed(() =>
  changeKinds.map((value) => ({
    value,
    label: t(`schedule.changes.kind.options.${value}`),
  })),
);

const rows = computed(() =>
  scheduleChangeRows(changes.value, lessons.value, subjects.value ?? []).map(
    (row) => {
      const { lesson, original, change } = row;
      return {
        ...row,
        subject: original ? getDisplayName(original) : t('common.unknown'),
        newSubject: change.subject ? subjectLabel(change.subject, t, te) : '',
        course: lesson?.courseName
          ? courseLabel(lesson.courseName, t, te)
          : lesson?.courseId || change.courseId
            ? t('schedule.changes.specific_course')
            : t('schedule.changes.all_courses'),
      };
    },
  ),
);
const days = computed(() => {
  const matches = rankByQuery(rows.value, search.value, (row) =>
    [
      row.subject,
      row.newSubject,
      row.course,
      row.original?.room,
      row.change.room,
    ].map((text) => ({ text: text ?? '', weight: 1 })),
  );
  return scheduleChangeDays(matches, range.value, kind.value, today.value);
});

const DAYS_PER_PAGE = 10;
const limit = ref(DAYS_PER_PAGE);
watch([range, kind, search], () => (limit.value = DAYS_PER_PAGE));

const showFilters = ref(false);
const filtered = computed(() => range.value !== 'all' || kind.value !== 'all');

function resetFilters() {
  range.value = 'all';
  kind.value = 'all';
  search.value = '';
}

const editingId = ref<string | null>(null);
const editing = computed(() =>
  editingId.value
    ? rows.value.find((row) => row.change.id === editingId.value)
    : undefined,
);
</script>

<template>
  <div class="flex w-full flex-1 flex-col">
    <div
      v-if="loadingChanges || loadingLessons"
      class="flex justify-center p-8"
    >
      <BaseSpinner />
    </div>
    <BaseLoadError v-else-if="changesLoadFailed" @retry="loadChanges">
      {{ t('schedule.errors.load_changes') }}
    </BaseLoadError>
    <BaseLoadError v-else-if="lessonsLoadFailed" @retry="loadLessons">
      {{ t('schedule.errors.load') }}
    </BaseLoadError>
    <BaseEmptyState
      v-else-if="!changes.length"
      :icon="CalendarDays"
      class="flex-1"
    >
      {{ t('schedule.changes.empty') }}
    </BaseEmptyState>
    <template v-else>
      <div class="flex items-center gap-2">
        <BaseSearchInput
          id="schedule-change-search"
          v-model="search"
          class="min-w-0 flex-1"
          :placeholder="t('schedule.changes.search')"
        />
        <BaseTooltip
          :content="t('schedule.changes.filters.title')"
          placement="bottom"
        >
          <!-- A tooltip never opens on touch, so an active filter shows on the
             button itself. -->
          <BaseButton
            :variant="filtered ? 'action' : 'ghost'"
            :surface="!filtered"
            :icon="ListFilter"
            :aria-label="
              filtered
                ? t('schedule.changes.filters.title_active')
                : t('schedule.changes.filters.title')
            "
            @click="showFilters = true"
          />
        </BaseTooltip>
      </div>
      <BaseModal :open="showFilters" sheet @cancel="showFilters = false">
        <template #title>{{ t('schedule.changes.filters.title') }}</template>
        <template #content>
          <div class="-mx-4 flex flex-col [--list-inset:--spacing(4)]">
            <BaseList
              v-model="range"
              select
              :options="ranges"
              :title="t('schedule.changes.range.label')"
            >
              <template #label>{{
                t('schedule.changes.range.label')
              }}</template>
            </BaseList>
            <BaseList
              v-model="kind"
              select
              :options="kinds"
              :title="t('schedule.changes.kind.label')"
              :separator="false"
            >
              <template #label>{{ t('schedule.changes.kind.label') }}</template>
            </BaseList>
          </div>
        </template>
      </BaseModal>
      <BaseEmptyState
        v-if="!days.length"
        :icon="CalendarDays"
        class="flex-1"
        :primary-action="resetFilters"
      >
        {{ t('schedule.changes.empty_filtered') }}
        <template #primary-action-label>{{
          t('tasks.actions.reset_filters')
        }}</template>
      </BaseEmptyState>
      <section
        v-for="[date, entries] in days.slice(0, limit)"
        :key="date"
        class="mt-6"
      >
        <h3 class="text-sm font-medium text-on-ghost-muted">
          <time :datetime="date">{{
            dateFormat.format(parseIsoDate(date))
          }}</time>
        </h3>
        <ul>
          <li v-for="(row, index) in entries" :key="row.change.id">
            <div v-if="index" class="separator"></div>
            <GroupSettingsScheduleChange
              :date="date"
              :original="row.original"
              :change="row.change"
              :subject="row.subject"
              :new-subject="row.newSubject"
              :course="row.course"
              :can-manage="canManage"
              @edit="editingId = row.change.id"
              @delete="deleteChange(row.change.id)"
            />
          </li>
        </ul>
      </section>
      <BaseButton
        v-if="days.length > limit"
        class="mx-auto mt-4"
        surface
        @click="limit += DAYS_PER_PAGE"
      >
        {{ t('common.actions.load_more') }}
      </BaseButton>
      <ScheduleChangeModal
        v-if="canManage"
        :lesson="editing?.original ?? null"
        :change="editing?.change ?? null"
        :week-start="editing?.change.weekStart ?? ''"
        :day-label="editing ? dateFormat.format(editing.originalDate) : ''"
        @close="editingId = null"
        @saved="editingId = null"
      />
    </template>
  </div>
</template>
