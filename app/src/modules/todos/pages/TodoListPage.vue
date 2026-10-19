<script setup lang="ts">
import TodoList from '@/modules/todos/components/TodoList.vue';
import { Plus } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useTodoFormModal } from '@/modules/todos/stores/useTodoFormModal';
import type { HelpSection } from '@/common/types';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);

const privateTaskFormModal = useTodoFormModal();
</script>

<template>
  <div class="flex flex-1 flex-col p-4">
    <div class="animate-enter">
      <BasePageHeader>
        <template #info>
          <BaseInfoButton
            :title="t('todos.help.title')"
            :sections="tm('todos.help.sections') as HelpSection[]"
          />
        </template>
        <template #action>
          <BaseTooltip :content="t('todos.actions.create')" placement="bottom">
            <BaseButton
              variant="action"
              :icon="Plus"
              icon-classes="size-6"
              @click="privateTaskFormModal.openNew({ local: true })"
            />
          </BaseTooltip>
        </template>
      </BasePageHeader>
    </div>

    <TodoList class="flex-1" />
  </div>
</template>
