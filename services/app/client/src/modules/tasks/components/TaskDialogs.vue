<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue';
import { useTasks } from '@/modules/tasks/composables/useTasks';

const TaskReportModal = defineAsyncComponent(
  () => import('./TaskReportModal.vue'),
);
const TaskInfoModal = defineAsyncComponent(() => import('./TaskInfoModal.vue'));

const {
  user,
  infoItem,
  showReportConfirm,
  reportCategory,
  reportReason,
  doReport,
  cancelReport,
} = useTasks();

const reportMounted = ref(showReportConfirm.value);
const infoMounted = ref(!!infoItem.value);

if (!reportMounted.value) {
  const stop = watch(showReportConfirm, (open) => {
    if (!open) return;
    reportMounted.value = true;
    stop();
  });
}

if (!infoMounted.value) {
  const stop = watch(infoItem, (item) => {
    if (!item) return;
    infoMounted.value = true;
    stop();
  });
}
</script>

<!-- The dialogs a task card's menu opens, for the page that owns the tasks. -->
<template>
  <TaskReportModal
    v-if="reportMounted"
    v-model:category="reportCategory"
    v-model:reason="reportReason"
    :open="showReportConfirm"
    @confirm="doReport"
    @cancel="cancelReport"
  />

  <TaskInfoModal
    v-if="infoMounted"
    :open="!!infoItem"
    :item="infoItem"
    :is-super-admin="user?.role === 'superadmin'"
    @cancel="infoItem = null"
  />
</template>
