<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { useMountedOnceOpened } from '@/common/composables/useMountedOnceOpened';
import { useTasks } from '@/modules/tasks/composables/useTasks';

const TaskReportModal = defineAsyncComponent(
  () => import('./TaskReportModal.vue'),
);
const TaskInfoModal = defineAsyncComponent(() => import('./TaskInfoModal.vue'));

const { user, infoItem, reportDialog } = useTasks();
const {
  isOpen: isReporting,
  isSending,
  category,
  reason,
  submit,
  cancel,
} = reportDialog;

const reportMounted = useMountedOnceOpened(() => isReporting.value);
const infoMounted = useMountedOnceOpened(() => !!infoItem.value);
</script>

<!-- The dialogs a task card's menu opens, for the page that owns the tasks. -->
<template>
  <TaskReportModal
    v-if="reportMounted"
    v-model:category="category"
    v-model:reason="reason"
    :open="isReporting"
    :loading="isSending"
    @confirm="submit"
    @cancel="cancel"
  />

  <TaskInfoModal
    v-if="infoMounted"
    :open="!!infoItem"
    :item="infoItem"
    :is-super-admin="user?.role === 'superadmin'"
    @cancel="infoItem = null"
  />
</template>
