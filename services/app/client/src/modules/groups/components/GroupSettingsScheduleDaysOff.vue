<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil, Plus } from '@lucide/vue';
import type { SaveDayOffDto } from '@/api/schema';
import { localizedName } from '@/common/utils/localizedName';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import ScheduleDayOffModal from '@/modules/schedule/components/ScheduleDayOffModal.vue';
import { useScheduleDaysOff } from '@/modules/schedule/composables/useScheduleDaysOff';
import type { DayOff } from '@/modules/schedule/types';
import { parseIsoDate } from '@/modules/schedule/utils/weekday';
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
  holidays,
  loading,
  loadFailed,
  reload,
  saving,
  saveDayOff,
  deleteDayOff,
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
}: Pick<DayOff, 'startDate' | 'endDate'>) =>
  startDate === endDate
    ? dayFormat.value.format(parseIsoDate(startDate))
    : rangeFormat.value.formatRange(
        parseIsoDate(startDate),
        parseIsoDate(endDate),
      );

const isFormOpen = ref(false);
/** The day off in the form; none for a new one. */
const editing = shallowRef<DayOff | null>(null);

function openForm(dayOff: DayOff | null) {
  editing.value = dayOff;
  isFormOpen.value = true;
}

async function save(dayOff: SaveDayOffDto) {
  if (await saveDayOff(dayOff, editing.value?.id)) isFormOpen.value = false;
}

async function remove() {
  if (editing.value && (await deleteDayOff(editing.value.id))) {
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
          <BaseButton v-if="canManage" :icon="Plus" @click="openForm(null)">
            {{ t('common.actions.add') }}
          </BaseButton>
        </template>
        <p v-if="added.length === 0" class="type-prose">
          {{ t('schedule.days_off.added.empty') }}
        </p>
        <div v-else class="list-bleed">
          <BaseList
            v-for="(dayOff, index) in added"
            :key="dayOff.id"
            :label="dayOff.name"
            :desc="formatDays(dayOff)"
            :readonly="!canManage"
            :separator="index !== added.length - 1"
            @click="canManage && openForm(dayOff)"
          >
            <Pencil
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
      :day-off="editing"
      :saving="saving"
      @save="save"
      @delete="remove"
      @cancel="isFormOpen = false"
    />
  </div>
</template>
