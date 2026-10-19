<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import { PROMINENT_ICON_CLASSES } from '@/shell/composables/usePageActions';

const { t } = useI18n();
const { canCreate, openCreateForm } = provideTasks();
</script>

<template>
  <!-- Stays in place from the list into an opened task, where the list's own
       actions leave. -->
  <AppPageActions v-if="canCreate" v-slot="{ docked, size }" trailing>
    <BaseTooltip
      :content="t('tasks.actions.create')"
      :placement="docked ? 'top' : 'bottom'"
    >
      <BaseButton
        :variant="docked ? 'glass' : 'action'"
        :size="size"
        :aria-label="t('tasks.form.new')"
        :icon="Plus"
        :icon-classes="PROMINENT_ICON_CLASSES[size]"
        @click="openCreateForm"
      />
    </BaseTooltip>
  </AppPageActions>

  <BasePageStack root-page="TaskListPage" pushed-route="group-task" />

  <TaskDialogs />
</template>
