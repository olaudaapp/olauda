<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { EditIcon, PlusIcon } from '@/common/icons';
import { localizedName } from '@/common/utils/localizedName';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import ScheduleDayOffModal from '@/modules/schedule/components/ScheduleDayOffModal.vue';
import { useScheduleDaysOff } from '@/modules/schedule/composables/useScheduleDaysOff';
import type { AddedDays } from '@/modules/schedule/types';
import { parseIsoDate } from '@/common/utils/isoDate';
import GroupHolidaySource from './GroupHolidaySource.vue';

const { t, locale } = useI18n();
const groupId = useGroupPageId();
const { activeHolidayRegion, checkPermission } = useGroups();
const canManage = computed(() => checkPermission('manage_schedule_changes'));
const canSetRegion = computed(() =>
  checkPermission('edit_group_configuration'),
);

const {
  added,
  schedule,
  holidays,
  loading,
  loadFailed,
  reload,
  saving,
  saveDays,
  deleteDays,
  toggleHoliday,
} = useScheduleDaysOff();

const dayFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }),
);
const rangeFormat = computed(
  () => new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }),
);

const formatDays = ({
  startDate,
  endDate,
}: Pick<AddedDays, 'startDate' | 'endDate'>) =>
  startDate === endDate
    ? dayFormat.value.format(parseIsoDate(startDate))
    : rangeFormat.value.formatRange(
        parseIsoDate(startDate),
        parseIsoDate(endDate),
      );

const isFormOpen = ref(false);
/** The days in the form; none for new ones. */
const editing = shallowRef<(AddedDays & { id: string }) | null>(null);

function openForm(days: (AddedDays & { id: string }) | null) {
  editing.value = days;
  isFormOpen.value = true;
}

async function save(days: AddedDays) {
  if (await saveDays(days, editing.value?.id)) isFormOpen.value = false;
}

async function remove() {
  if (editing.value && (await deleteDays(editing.value))) {
    isFormOpen.value = false;
  }
}
</script>

<template>
  <div class="flex w-full flex-1 flex-col gap-8">
    <BaseLoading v-if="loading" />
    <BaseLoadError v-else-if="loadFailed" @retry="reload">
      {{ t('schedule.errors.load_days_off') }}
    </BaseLoadError>

    <template v-else>
      <BaseSection :title="t('schedule.days_off.added.title')">
        <template #action>
          <BaseButton v-if="canManage" :icon="PlusIcon" @click="openForm(null)">
            {{ t('common.actions.add') }}
          </BaseButton>
        </template>
        <p v-if="added.length === 0" class="type-prose">
          {{ t('schedule.days_off.added.empty') }}
        </p>
        <div v-else class="list-bleed">
          <BaseList
            v-for="(days, index) in added"
            :key="days.id"
            :label="
              days.kind === 'off' ? days.name : t('schedule.short_days.value')
            "
            :desc="formatDays(days)"
            :readonly="!canManage"
            :separator="index !== added.length - 1"
            @click="canManage && openForm(days)"
          >
            <EditIcon
              v-if="canManage"
              :size="18"
              class="shrink-0 text-on-ghost-muted"
              aria-hidden="true"
            />
          </BaseList>
        </div>
      </BaseSection>

      <BaseSection
        :title="t('schedule.days_off.holidays.title')"
        :description="
          activeHolidayRegion
            ? t('schedule.days_off.holidays.description')
            : t('schedule.days_off.holidays.empty')
        "
      >
        <template v-if="activeHolidayRegion">
          <div class="list-bleed">
            <BaseList
              v-for="(holiday, index) in holidays"
              :key="holiday.key"
              :label="localizedName(holiday.name, locale)"
              :desc="formatDays(holiday)"
              toggle
              :checked="holiday.applies"
              :disabled="!canManage"
              :separator="index !== holidays.length - 1"
              @update:checked="toggleHoliday(holiday)"
            />
          </div>
          <GroupHolidaySource />
        </template>
        <BaseButton
          v-else-if="canSetRegion"
          surface
          class="self-start"
          @click="
            $router.push({
              name: 'group-admin',
              params: { groupId, tab: 'general', subTab: 'region' },
            })
          "
        >
          {{ t('schedule.actions.set_region') }}
        </BaseButton>
      </BaseSection>
    </template>

    <ScheduleDayOffModal
      :open="isFormOpen"
      :days="editing"
      :schedule="schedule"
      :saving="saving"
      @save="save"
      @delete="remove"
      @cancel="isFormOpen = false"
    />
  </div>
</template>
