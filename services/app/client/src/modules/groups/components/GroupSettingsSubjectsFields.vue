<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  SUBJECT_NAME_MAX_LENGTH,
  subjectCategoriesFor,
} from '@/modules/courses/types';
import { categoryLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { SubjectForm } from '@/modules/groups/composables/useSubjectForm';
import { CUSTOM_SUBJECT_OPTION } from '@/modules/groups/composables/useSubjectNamePicker';

/** The fields of a new subject and of one being edited. */
const props = defineProps<{
  /** Starts the ids of the fields. */
  id: string;
  form: SubjectForm;
  isNew?: boolean;
  categoryHint?: string;
  disabled: boolean;
}>();

const emit = defineEmits<{
  /** Enter in the name, which has no form around it on a page. */
  submit: [];
}>();

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);
const { activeGroupType, activeGroupDaltonEnabled } = useGroups();

const { namePicker, category, setCategory, isDalton } = props.form;
const { selection, customName, options, isCustom } = namePicker;

const categoryOptions = computed(() =>
  subjectCategoriesFor(activeGroupType.value).map((value) => ({
    value,
    label: categoryLabel(value, t, te),
  })),
);

const customNameInput = useTemplateRef<{ focus: () => void }>(
  'customNameInput',
);

async function pickName(picked: string) {
  selection.value = picked;
  if (picked !== CUSTOM_SUBJECT_OPTION) return;
  await nextTick();
  customNameInput.value?.focus();
}
</script>

<template>
  <BaseFormGroup
    :id="`${id}-name`"
    :label="t('courses.subject.name')"
    :required="isNew"
  >
    <BaseSelect
      :id="`${id}-name`"
      :model-value="selection"
      :disabled="disabled"
      :options="options"
      @update:model-value="pickName"
    />
  </BaseFormGroup>

  <BaseFormGroup
    v-if="isCustom"
    :id="`${id}-custom-name`"
    :label="t('courses.subject.custom_name')"
    required
  >
    <BaseInput
      :id="`${id}-custom-name`"
      ref="customNameInput"
      v-model="customName"
      :maxlength="SUBJECT_NAME_MAX_LENGTH"
      :placeholder="isNew ? t('courses.subject_list.new') : undefined"
      :disabled="disabled"
      @keyup.enter="emit('submit')"
    />
  </BaseFormGroup>

  <BaseFormGroup
    :id="`${id}-category`"
    :label="t('courses.subject.category')"
    :required="isNew"
    :hint="categoryHint"
  >
    <BaseSelect
      :id="`${id}-category`"
      :model-value="category"
      :disabled="disabled"
      :options="categoryOptions"
      @update:model-value="setCategory"
    />
  </BaseFormGroup>

  <BaseFormGroup v-if="activeGroupDaltonEnabled" :id="`${id}-dalton`">
    <div class="flex items-center justify-between">
      <label class="text-sm font-medium" :for="`${id}-dalton`">{{
        t('courses.subject.dalton')
      }}</label>
      <BaseToggle
        :id="`${id}-dalton`"
        v-model="isDalton"
        :disabled="disabled"
      />
    </div>
  </BaseFormGroup>
</template>
