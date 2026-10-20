<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useHolidayRegionPicker } from '@/modules/groups/composables/useHolidayRegionPicker';
import type { HolidayRegion } from '@/modules/groups/types';

defineProps<{
  disabled?: boolean;
}>();

const region = defineModel<HolidayRegion | null>({ required: true });

const { t } = useI18n();
const id = useId();

const {
  countryOptions,
  loadingCountries,
  loadingAreas,
  groupOptions,
  subdivisionSelects,
  pickCountry,
  pickGroup,
  pickSubdivision,
} = useHolidayRegionPicker(region);
</script>

<template>
  <BaseFormGroup :id="`${id}-country`">
    <BaseLabel :for="`${id}-country`">{{
      t('groups.settings.holidays.fields.country')
    }}</BaseLabel>
    <BaseSelect
      :id="`${id}-country`"
      :model-value="region?.country ?? ''"
      :options="countryOptions"
      :disabled="disabled || loadingCountries"
      @update:model-value="pickCountry"
    />
  </BaseFormGroup>

  <BaseFormGroup
    v-for="(select, depth) in subdivisionSelects"
    :id="`${id}-subdivision-${depth}`"
    :key="depth"
  >
    <BaseLabel :for="`${id}-subdivision-${depth}`">{{
      select.label
    }}</BaseLabel>
    <BaseSelect
      :id="`${id}-subdivision-${depth}`"
      :model-value="select.value"
      :options="select.options"
      :disabled="disabled || loadingAreas"
      @update:model-value="(code) => pickSubdivision(depth, code)"
    />
  </BaseFormGroup>

  <BaseFormGroup v-if="groupOptions.length > 0" :id="`${id}-group`">
    <BaseLabel :for="`${id}-group`">{{
      t('groups.settings.holidays.fields.group')
    }}</BaseLabel>
    <BaseSelect
      :id="`${id}-group`"
      :model-value="region?.group ?? ''"
      :options="groupOptions"
      :disabled="disabled || loadingAreas"
      @update:model-value="pickGroup"
    />
  </BaseFormGroup>
</template>
