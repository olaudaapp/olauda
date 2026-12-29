<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import {
  OTHER_SUBJECT,
  type SubjectChoice,
} from '@/modules/courses/composables/useSubjectChoice';
import { CUSTOM_SUBJECT_MAX_LENGTH } from '@/modules/courses/types';

const props = defineProps<{
  /** Names the subject's field; the other two take theirs from it. */
  id: string;
  choice: SubjectChoice;
}>();

const { t } = useI18n();
const {
  subjectSel,
  subjectOther,
  courseSel,
  needsCourse,
  subjectOptions,
  courseOptions,
  errorOf,
} = props.choice;
</script>

<template>
  <BaseFormGroup
    :id="id"
    :label="t('tasks.fields.subject')"
    required
    :error="errorOf('subject')"
  >
    <BaseSelect :id="id" v-model="subjectSel" :options="subjectOptions" />
  </BaseFormGroup>

  <BaseFormGroup
    v-if="needsCourse"
    :id="`${id}Course`"
    :label="t('tasks.fields.course')"
    required
    :error="errorOf('course')"
  >
    <BaseSelect
      :id="`${id}Course`"
      v-model="courseSel"
      :options="courseOptions"
    />
  </BaseFormGroup>

  <BaseFormGroup
    v-if="subjectSel === OTHER_SUBJECT"
    :id="`${id}Other`"
    :label="t('tasks.fields.custom_subject')"
    required
    :error="errorOf('name')"
  >
    <BaseInput
      :id="`${id}Other`"
      v-model="subjectOther"
      :maxlength="CUSTOM_SUBJECT_MAX_LENGTH"
    />
  </BaseFormGroup>
</template>
