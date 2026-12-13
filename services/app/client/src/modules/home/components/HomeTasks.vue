<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { CheckCircle2, ChevronRight, ListTodo } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import TaskSkeleton from '@/modules/tasks/components/TaskSkeleton.vue';
import { useCardEntrance } from '@/common/composables/useCardEntrance';
import { collapseHeight } from '@/common/utils/collapse';

const props = defineProps<{
  /** How many of the open tasks to show. */
  count: number;
}>();

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const groupId = useGroupPageId();

// The open tasks, in the task list's order: pinned ones first, then by due date.
const {
  loading: loadingTasks,
  initialLoad,
  listLoadError,
  reloadList,
  hasAnyItems,
  showOldEntries,
  filteredItems,
  openMenuId,
  onMenuAction,
  archiveItem,
  dismissedItems,
  useListTransitions,
  canDelete,
  canAttachFiles,
  isChecked,
  toggleCheck,
  isPinned,
  triggerFileDrop,
  canCreate,
  openCreateForm,
} = provideTasks({
  tab: 'all',
  showOldEntries: false,
  allCourses: false,
  subject: '',
  hideChecked: true,
});

const visibleTasks = computed(() =>
  filteredItems.value
    .filter((item) => !dismissedItems.has(item.id))
    .slice(0, props.count),
);

const showTaskSkeleton = computed(
  () => loadingTasks.value && initialLoad.value,
);

const emptyDescription = computed(() => {
  if (hasAnyItems.value) {
    return canCreate.value ? t('home.tasks.empty.description') : '';
  }
  return canCreate.value
    ? t('home.tasks.empty_group.description')
    : t('tasks.empty.description_read_only');
});

// Stays in the flow while it folds away, so the rows below follow it up.
function collapseLeavingRow(el: Element, done: () => void) {
  if (!useListTransitions.value) done();
  else collapseHeight(el as HTMLElement, done);
}

const {
  isEntering: isCardEntering,
  handleEntranceEnd: handleCardAnimationEnd,
} = useCardEntrance(
  computed(() => visibleTasks.value.map((task) => task.id)),
  showTaskSkeleton,
);
</script>

<template>
  <div class="flex flex-col">
    <BasePageHeader
      class="mb-2! cursor-pointer"
      @click="
        $router.push({
          name: 'group-tasks',
          params: { groupId },
          query: { category: 'all' },
        })
      "
    >
      {{ t('tasks.list.title') }}
      <template #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div class="relative flex flex-col w-full max-w-192 mx-auto">
      <TaskSkeleton v-if="showTaskSkeleton" :count="count" />

      <template v-else>
        <TransitionGroup
          :css="useListTransitions"
          name="task-list"
          tag="div"
          class="flex flex-col relative max-md:-mx-4"
          @leave="collapseLeavingRow"
        >
          <!-- The fragment key prefixes both children's keys, so a separator
               folds away with the card below it and the next one takes over. -->
          <template v-for="(task, index) in visibleTasks" :key="task.id">
            <div
              v-if="index > 0"
              class="separator ml-12 md:ml-11 mr-4"
              :class="{ 'animate-enter': isCardEntering(task.id) }"
            ></div>
            <TaskCard
              :class="{ 'animate-enter': isCardEntering(task.id) }"
              :item="task"
              show-category
              :is-archive-view="showOldEntries"
              :is-checked="isChecked(task.id)"
              :is-pinned="isPinned(task.id)"
              :is-menu-open="openMenuId === task.id"
              :can-check="!!user"
              :can-attach-files="canAttachFiles"
              :can-delete="canDelete(task)"
              @toggle-check="toggleCheck(task)"
              @swipe="archiveItem(task)"
              @menu-action="(action) => onMenuAction(action, task)"
              @open-menu="openMenuId = task.id"
              @close-menu="openMenuId = null"
              @file-drop="(files) => triggerFileDrop(task, files)"
              @animationend="handleCardAnimationEnd($event, task.id)"
            />
          </template>
        </TransitionGroup>

        <BaseLoadError
          v-if="!loadingTasks && listLoadError && visibleTasks.length === 0"
          @retry="reloadList"
        >
          {{ t('tasks.errors.load') }}
        </BaseLoadError>

        <BaseEmptyState
          v-else-if="!loadingTasks && visibleTasks.length === 0"
          class="py-4!"
          :icon="hasAnyItems ? CheckCircle2 : ListTodo"
          :primary-action="canCreate ? openCreateForm : undefined"
        >
          {{
            hasAnyItems
              ? t('home.tasks.empty.title')
              : t('home.tasks.empty_group.title')
          }}
          <template v-if="emptyDescription" #message>
            {{ emptyDescription }}
          </template>
          <template #primary-action-label>{{
            t('tasks.actions.create')
          }}</template>
        </BaseEmptyState>
      </template>
    </div>

    <TaskDialogs />
  </div>
</template>

<style scoped>
.task-list-leave-active {
  animation: none !important;
}

.task-list-move {
  transition: transform 0.5s cubic-bezier(0.25, 1, 0.5, 1);
}
</style>
