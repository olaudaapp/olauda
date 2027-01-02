<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import type { ExistingTasks } from '@/modules/tasks/types';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import TaskMeta from './TaskMeta.vue';
import TaskPreview from './TaskPreview.vue';

const props = defineProps<{
  open: boolean;
  /** Stays while the dialog closes. */
  existing: ExistingTasks | null;
  timeZone: string;
  /** Otherwise it is a private one about to be shared with the group. */
  isNew: boolean;
  loading: boolean;
}>();

const emit = defineEmits<{ view: []; addAnyway: []; cancel: [] }>();

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);

const message = computed(() => {
  if (!props.existing) return '';
  const { tasks, isExamConflict } = props.existing;
  const [task] = tasks;
  const details = {
    date: formatDueDate(
      new Date(task.dueDate),
      locale.value,
      'long',
      props.timeZone,
    ),
    subject: new Intl.ListFormat(locale.value).format(
      tasks.map(({ subjectName, courseName }) =>
        formatSubjectDisplay(subjectName, courseName, t, te),
      ),
    ),
  };
  if (isExamConflict) {
    return t('tasks.confirm_exam_conflict.description', details, tasks.length);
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
        ? t('tasks.confirm_exam_conflict.title', existing.tasks.length)
        : t('tasks.confirm_duplicate.title')
    "
    :submit-text="t('tasks.actions.view_existing')"
    :cancel-text="
      isNew ? t('tasks.actions.create_anyway') : t('tasks.actions.save_anyway')
    "
    :open="open"
    sheet
    :submit="() => emit('view')"
    :cancel="() => emit('addAnyway')"
    :loading="loading"
    @cancel="emit('cancel')"
  >
    <template #content>
      <div class="flex flex-col gap-4">
        <p>{{ message }}</p>

        <TaskPreview
          v-for="task in existing?.tasks"
          :key="task.id"
          :title="task.title"
          :description="task.description"
          :note="task.editorNote"
          :attachments="task.attachments"
        >
          <template #meta>
            <TaskMeta
              :item="task"
              :time-zone="timeZone"
              show-category
              exact-date
            />
          </template>
        </TaskPreview>
      </div>
    </template>
  </BaseModal>
</template>
