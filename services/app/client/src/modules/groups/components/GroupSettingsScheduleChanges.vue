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
import { isoDate } from '@/modules/schedule/utils/weekday';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { useQuery } from '@tanstack/vue-query';
import { rankByQuery } from '@/common/utils/searchRank';
import {
  changeDayHeading,
  changeKinds,
  changeRanges,
  scheduleChangeDays,
  scheduleChangeRows,
  type ChangeKind,
  type ChangeRange,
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
const { timetable, loadingLessons, lessonsLoadFailed, loadLessons } =
  useGroupScheduleAdmin();
const { checkPermission } = useGroups();
const { data: subjects } = useQuery(subjectsQuery(useGroupPageId()));
const { getDisplayName } = useScheduleDisplay();
const canManage = computed(() => checkPermission('manage_schedule_changes'));
const now = useNow({ interval: 60_000 });
const today = computed(() => isoDate(now.value));

const range = ref<ChangeRange>('upcoming');
const kind = ref<ChangeKind>('all');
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
  scheduleChangeRows(changes.value, timetable.value, subjects.value ?? []),
);
const matches = computed(() =>
  rankByQuery(rows.value, search.value, ({ lesson, original }) =>
    [
      getDisplayName(original),
      getDisplayName(lesson),
      lesson.courseName && courseLabel(lesson.courseName, t, te),
      original.room,
      lesson.room,
    ].map((text) => ({ text: text ?? '', weight: 1 })),
  ),
);
const daysIn = (shown: ChangeRange) =>
  scheduleChangeDays(matches.value, shown, kind.value, today.value);
const days = computed(() => daysIn(range.value));
/** Past changes the list leaves out until they are asked for. */
const hasHiddenPast = computed(
  () => range.value === 'upcoming' && daysIn('past').length > 0,
);

/* Only past days come in pages: they pile up, while few changes lie ahead. */
const PAST_DAYS_PER_PAGE = 10;
const pastLimit = ref(PAST_DAYS_PER_PAGE);
watch([range, kind, search], () => (pastLimit.value = PAST_DAYS_PER_PAGE));

const firstPastDay = computed(() =>
  days.value.findIndex(([date]) => date < today.value),
);
const shownDays = computed(() =>
  (firstPastDay.value < 0
    ? days.value
    : days.value.slice(0, firstPastDay.value + pastLimit.value)
  ).map(([date, entries], index) => ({
    date,
    entries,
    heading: changeDayHeading(date, today.value, locale.value),
    startsPast: range.value === 'all' && index === firstPastDay.value,
  })),
);

const showFilters = ref(false);
/** Seeing past changes as well narrows nothing down. */
const filtered = computed(
  () => !['upcoming', 'all'].includes(range.value) || kind.value !== 'all',
);

function showPast() {
  range.value = 'all';
}

function resetFilters() {
  range.value = 'upcoming';
  kind.value = 'all';
  search.value = '';
}

const editingId = ref<string | null>(null);
const editing = computed(() =>
  editingId.value
    ? rows.value.find((row) => row.change.id === editingId.value)
    : undefined,
);
const editingDayLabel = computed(() =>
  editing.value
    ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(
        editing.value.originalDate,
      )
    : '',
);

/** The form gives way to the question, which would open beneath it. */
function deleteEdited() {
  const id = editingId.value;
  editingId.value = null;
  if (id) void deleteChange(id);
}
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
      {{ t('schedule.changes.empty.title') }}
      <template v-if="canManage" #message>{{
        t('schedule.changes.empty.description')
      }}</template>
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
        :secondary-action="hasHiddenPast ? showPast : resetFilters"
      >
        {{
          filtered || search.trim()
            ? t('schedule.changes.empty_filtered')
            : t('schedule.changes.empty_upcoming')
        }}
        <template #secondary-action-label>{{
          hasHiddenPast
            ? t('schedule.actions.show_past_changes')
            : t('tasks.actions.reset_filters')
        }}</template>
      </BaseEmptyState>
      <div v-else class="mt-8 flex flex-col gap-8">
        <template
          v-for="{ date, entries, heading, startsPast } in shownDays"
          :key="date"
        >
          <h2 v-if="startsPast" class="not-first:mt-4">
            {{ t('schedule.changes.past') }}
          </h2>
          <section>
            <h3 class="mb-1">
              <time :datetime="date">
                {{ heading.name }}
                <span class="font-medium text-on-ghost-muted">
                  {{ heading.date }}
                </span>
              </time>
            </h3>
            <div class="-mx-6 flex flex-col">
              <GroupSettingsScheduleChange
                v-for="(row, index) in entries"
                :key="row.change.id"
                :lesson="row.lesson"
                :original="row.original"
                :date="date"
                :editable="canManage"
                :separator="index !== entries.length - 1"
                @edit="editingId = row.change.id"
              />
            </div>
          </section>
        </template>
        <BaseButton
          v-if="hasHiddenPast"
          surface
          class="self-start"
          @click="showPast"
        >
          {{ t('schedule.actions.show_past_changes') }}
        </BaseButton>
        <BaseButton
          v-else-if="shownDays.length < days.length"
          surface
          class="self-start"
          @click="pastLimit += PAST_DAYS_PER_PAGE"
        >
          {{ t('common.actions.load_more') }}
        </BaseButton>
      </div>
      <ScheduleChangeModal
        v-if="canManage"
        :lesson="editing?.original ?? null"
        :change="editing?.change ?? null"
        :week-start="editing?.change.weekStart ?? ''"
        :day-label="editingDayLabel"
        deletable
        @close="editingId = null"
        @saved="editingId = null"
        @delete="deleteEdited"
      />
    </template>
  </div>
</template>
