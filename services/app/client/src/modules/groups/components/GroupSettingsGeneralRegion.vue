<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroups } from '@/modules/groups/composables/useGroups';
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

const holidayRegionInput = ref<HolidayRegion | null>(activeHolidayRegion.value);

watch(activeHolidayRegion, (region) => {
  holidayRegionInput.value = region;
});

async function pickHolidayRegion(region: HolidayRegion | null) {
  if (isSameHolidayRegion(region, activeHolidayRegion.value)) return;
  holidayRegionInput.value = region;
  if (!(await saveHolidayRegion(region))) {
    holidayRegionInput.value = activeHolidayRegion.value;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 max-w-120">
    <p class="text-base/relaxed text-on-ghost-muted m-0">
      {{ t('groups.settings.region.description') }}
    </p>
    <p v-if="!canEditConfiguration" class="text-base text-on-ghost-muted m-0">
      {{ t('groups.settings.no_permission') }}
    </p>

    <GroupHolidayRegionPicker
      :model-value="holidayRegionInput"
      list
      :disabled="!canEditConfiguration || savingHolidayRegion"
      @update:model-value="pickHolidayRegion"
    />

    <GroupHolidaySource />
  </div>
</template>
