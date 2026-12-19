<script setup lang="ts">
import { computed, markRaw, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowLeftRight, Clock, Table } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import {
  groupScheduleSettingsRoute,
  type ScheduleSettingsPage,
} from '@/modules/groups/utils/routes';

const { t } = useI18n();
const groupId = useGroupPageId();

const pages = computed<
  { id: ScheduleSettingsPage; label: string; icon: Component }[]
>(() => [
  {
    id: 'lessons',
    label: t('schedule.editor.lessons'),
    icon: markRaw(Table),
  },
  {
    id: 'setup',
    label: t('schedule.config.title'),
    icon: markRaw(Clock),
  },
  {
    id: 'changes',
    label: t('schedule.changes.title'),
    icon: markRaw(ArrowLeftRight),
  },
]);
</script>

<template>
  <div class="flex w-full max-w-200 flex-col mx-auto">
    <div class="flex flex-col max-md:-mx-6">
      <BaseList
        v-for="(page, index) in pages"
        :key="page.id"
        :separator="index !== pages.length - 1"
        :to="groupScheduleSettingsRoute(groupId, page.id)"
      >
        <template #icon>
          <component :is="page.icon" :size="20" :stroke-width="1.8" />
        </template>
        <template #label>{{ page.label }}</template>
      </BaseList>
    </div>
  </div>
</template>
