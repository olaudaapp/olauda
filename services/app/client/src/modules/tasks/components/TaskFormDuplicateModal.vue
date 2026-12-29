<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import type { ExistingTask } from '@/modules/tasks/types';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import TaskMeta from './TaskMeta.vue';
import TaskPreview from './TaskPreview.vue';

const props = defineProps<{
  open: boolean;
  /** Stays while the dialog closes. */
  existing: ExistingTask | null;
  timeZone: string;
  loading: boolean;
}>();

const emit = defineEmits<{ view: []; createAnyway: []; cancel: [] }>();

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);

const message = computed(() => {
  if (!props.existing) return '';
  const { task, isExamConflict } = props.existing;
  const details = {
    date: formatDueDate(
      new Date(task.dueDate),
      locale.value,
      'long',
      props.timeZone,
    ),
    subject: formatSubjectDisplay(task.subjectName, task.courseName, t, te),
  };
  if (isExamConflict) {
    return t('tasks.confirm_exam_conflict.description', details);
  }
  if (task.category === 'exam') {
    return t('tasks.confirm_duplicate.description_exam', details);
  }
  return task.type
    ? t('tasks.confirm_duplicate.description_with_type', {
        ...details,
        type: t(`tasks.types.${task.type}`),
      })
    : t('tasks.confirm_duplicate.description', details);
});
</script>

<template>
  <BaseModal
    :title="
      existing?.isExamConflict
        ? t('tasks.confirm_exam_conflict.title')
        : t('tasks.confirm_duplicate.title')
    "
    :submit-text="t('tasks.actions.view_existing')"
    :cancel-text="t('tasks.actions.create_anyway')"
    :open="open"
    sheet
    :submit="() => emit('view')"
    :cancel="() => emit('createAnyway')"
    :loading="loading"
    @cancel="emit('cancel')"
  >
    <template #content>
      <p class="mb-4">
        {{ message }}
      </p>

      <TaskPreview
        v-if="existing"
        :title="existing.task.title"
        :description="existing.task.description"
        :note="existing.task.editorNote"
        :attachments="existing.task.attachments"
      >
        <template #meta>
          <TaskMeta
            :item="existing.task"
            :time-zone="timeZone"
            show-category
            exact-date
          />
        </template>
      </TaskPreview>
    </template>
  </BaseModal>
</template>
