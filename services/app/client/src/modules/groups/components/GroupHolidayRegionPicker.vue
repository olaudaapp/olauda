<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useHolidayRegionPicker } from '@/modules/groups/composables/useHolidayRegionPicker';
import type { HolidayRegion } from '@/modules/groups/types';

defineProps<{
  disabled?: boolean;
  /** Settings-page rows instead of labelled form selects. */
  list?: boolean;
}>();

const region = defineModel<HolidayRegion | null>({ required: true });

const { t } = useI18n();
const id = useId();

const {
  countryOptions,
  loadingCountries,
  loadingAreas,
  groupOptions,
  pickedGroup,
  subdivisionSelects,
  pickCountry,
  pickGroup,
  pickSubdivision,
} = useHolidayRegionPicker(region);

const fields = computed(() => [
  {
    key: 'country',
    label: t('groups.settings.region.fields.country'),
    value: region.value?.country ?? '',
    options: countryOptions.value,
    loading: loadingCountries.value,
    pick: pickCountry,
  },
  ...subdivisionSelects.value.map((select, depth) => ({
    key: `subdivision-${depth}`,
    label: select.label,
    value: select.value,
    options: select.options,
    loading: loadingAreas.value,
    pick: (code: string) => pickSubdivision(depth, code),
  })),
  ...(groupOptions.value.length > 0
    ? [
        {
          key: 'group',
          label: t('groups.settings.region.fields.group'),
          value: pickedGroup.value,
          options: groupOptions.value,
          loading: loadingAreas.value,
          pick: pickGroup,
        },
      ]
    : []),
]);
</script>

<template>
  <div v-if="list" class="flex flex-col max-md:-mx-6">
    <BaseList
      v-for="(field, index) in fields"
      :key="field.key"
      select
      :separator="index !== fields.length - 1"
      :model-value="field.value"
      :options="field.options"
      :title="field.label"
      :disabled="disabled || field.loading"
      @update:model-value="field.pick"
    >
      <template #label>{{ field.label }}</template>
    </BaseList>
  </div>

  <template v-else>
    <BaseFormGroup
      v-for="field in fields"
      :id="`${id}-${field.key}`"
      :key="field.key"
    >
      <BaseLabel :for="`${id}-${field.key}`">{{ field.label }}</BaseLabel>
      <BaseSelect
        :id="`${id}-${field.key}`"
        :model-value="field.value"
        :options="field.options"
        :disabled="disabled || field.loading"
        @update:model-value="field.pick"
      />
    </BaseFormGroup>
  </template>
</template>
