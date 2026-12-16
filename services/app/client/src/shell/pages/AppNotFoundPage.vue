<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
  Home,
  ListTodo,
  CalendarDays,
  NotebookText,
  ChevronLeft,
} from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useBackButton } from '@/common/composables/useBackButton';

const router = useRouter();
useBackButton(true);
const { t } = useI18n();

const { contextGroupId } = useGroups();

const groupLinks = computed(() => {
  const params = { groupId: contextGroupId.value };
  return [
    {
      key: 'home',
      title: t('home.title'),
      description: t('home.description'),
      icon: Home,
      to: { name: 'group-home', params },
    },
    {
      key: 'tasks',
      title: t('tasks.list.title'),
      description: t('tasks.list.description'),
      icon: ListTodo,
      to: { name: 'group-tasks', params },
    },
    {
      key: 'schedule',
      title: t('schedule.title'),
      description: t('schedule.description'),
      icon: CalendarDays,
      to: { name: 'group-schedule', params },
    },
    {
      key: 'notes',
      title: t('notes.library.title'),
      description: t('notes.library.description'),
      icon: NotebookText,
      to: { name: 'group-notes', params },
    },
  ];
});

const goBack = () => {
  if (window.history.length > 1) {
    router.back();
  } else {
    void router.push(
      contextGroupId.value
        ? { name: 'group-home', params: { groupId: contextGroupId.value } }
        : { name: 'groups' },
    );
  }
};
</script>

<template>
  <div class="w-full p-4 max-w-200 my-0 mx-0 md:my-10 md:mx-auto">
    <div class="flex flex-col items-center text-center py-5 max-xs:py-2.5">
      <div
        class="font-display text-[96px] font-bold text-on-ghost leading-none mb-4 tracking-[-0.02em] max-md:text-[72px] max-xs:text-[64px]"
      >
        404
      </div>
      <h1
        class="font-display text-[32px] font-semibold text-on-ghost m-0 mb-3 max-md:text-[24px]"
      >
        {{ t('shell.not_found.title') }}
      </h1>
      <p
        class="text-base text-on-ghost-muted m-0 mb-12 max-w-125 max-md:text-sm max-md:mb-8"
      >
        {{ t('shell.not_found.description') }}
      </p>

      <div v-if="contextGroupId" class="w-full mb-8">
        <div
          class="grid w-full gap-3 grid-cols-[repeat(auto-fit,minmax(280px,1fr))] max-md:grid-cols-1"
        >
          <router-link
            v-for="link in groupLinks"
            :key="link.key"
            :to="link.to"
            class="flex items-center gap-2 p-3 bg-surface border border-ghost-border shadow-input rounded-xl no-underline transition-all duration-150 ease cursor-pointer hover:bg-surface-highlight"
          >
            <div
              class="shrink-0 w-10 h-10 flex items-center justify-center text-on-ghost-muted"
            >
              <component :is="link.icon" :size="24" />
            </div>
            <div class="flex-1 text-left">
              <div class="text-base/tight font-semibold text-on-ghost">
                {{ link.title }}
              </div>
              <div class="text-sm text-on-ghost-muted">
                {{ link.description }}
              </div>
            </div>
          </router-link>
        </div>
      </div>

      <div class="mt-4">
        <BaseButton variant="ghost" :icon="ChevronLeft" @click="goBack">
          {{ t('common.actions.back') }}
        </BaseButton>
      </div>
    </div>
  </div>
</template>
