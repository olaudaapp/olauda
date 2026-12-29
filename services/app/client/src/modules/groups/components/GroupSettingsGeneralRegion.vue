<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePendingChoice } from '@/modules/groups/composables/usePendingChoice';
import { isSameHolidayRegion } from '@/modules/groups/utils/holidayRegions';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';
import GroupHolidaySource from './GroupHolidaySource.vue';
import type { HolidayRegion } from '@/modules/groups/types';

const { t } = useI18n();
const { activeHolidayRegion, checkPermission } = useGroups();
const canEditConfiguration = computed(() =>
  checkPermission('edit_group_configuration'),
);

const { savingHolidayRegion, saveHolidayRegion } = useGroupGeneralSettings();

const { shown: shownRegion, choose } = usePendingChoice(
  activeHolidayRegion,
  saveHolidayRegion,
);

function pickHolidayRegion(region: HolidayRegion | null) {
  if (!isSameHolidayRegion(region, activeHolidayRegion.value)) {
    void choose(region);
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 max-w-form">
    <p class="type-prose">
      {{ t('groups.settings.region.description') }}
    </p>
    <p v-if="!canEditConfiguration" class="text-base">
      {{ t('groups.settings.no_permission') }}
    </p>

    <GroupHolidayRegionPicker
      :model-value="shownRegion"
      list
      :disabled="!canEditConfiguration || savingHolidayRegion"
      @update:model-value="pickHolidayRegion"
    />

    <GroupHolidaySource />
  </div>
</template>
