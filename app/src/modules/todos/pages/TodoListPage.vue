<script setup lang="ts">
import TodoList from '@/modules/todos/components/TodoList.vue';
import { Plus } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useTodoFormModal } from '@/modules/todos/stores/useTodoFormModal';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import { PROMINENT_ICON_CLASSES } from '@/shell/composables/usePageActions';

const { t } = useI18n();

const privateTaskFormModal = useTodoFormModal();
</script>

<template>
  <div class="flex flex-1 flex-col p-4">
    <AppPageActions v-slot="{ docked, size }">
      <BaseTooltip
        :content="t('todos.actions.create')"
        :placement="docked ? 'top' : 'bottom'"
      >
        <BaseButton
          :variant="docked ? 'glass' : 'action'"
          :size="size"
          :aria-label="t('todos.actions.create')"
          :icon="Plus"
          :icon-classes="PROMINENT_ICON_CLASSES[size]"
          @click="privateTaskFormModal.openNew({ local: true })"
        />
      </BaseTooltip>
    </AppPageActions>

    <TodoList class="flex-1" />
  </div>
</template>
