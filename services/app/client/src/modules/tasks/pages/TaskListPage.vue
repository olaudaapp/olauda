<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onActivated,
  onDeactivated,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import {
  useIsWideViewport,
  useSplitView,
} from '@/common/composables/useViewport';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useIntersectionObserver } from '@vueuse/core';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import { ListFilter, ListTodo } from '@lucide/vue';

import { useTasks } from '@/modules/tasks/composables/useTasks';
import { useCardEntrance } from '@/common/composables/useCardEntrance';
import { useDueSections } from '@/modules/tasks/composables/useDueSections';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useDaltonBanner } from '@/modules/tasks/composables/useDaltonBanner';
import { recapRoute } from '@/modules/recap/utils/routes';

import TaskSkeleton from '@/modules/tasks/components/TaskSkeleton.vue';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import TaskDaltonBanner from '@/modules/tasks/components/TaskDaltonBanner.vue';
import TaskQuickFilters from '@/modules/tasks/components/TaskQuickFilters.vue';
import CoursePersonalizedViewNotice from '@/modules/courses/components/CoursePersonalizedViewNotice.vue';
import AppPageActions from '@/shell/components/AppPageActions.vue';

import { isValidCategoryTab } from '@/modules/tasks/types';
import {
  isValidTaskType,
  typesForCategory,
} from '@/modules/tasks/utils/taskTypes';
import { collapseHeight, collapseTransition } from '@/common/utils/collapse';

const TaskDetailPage = defineAsyncComponent(
  () => import('./TaskDetailPage.vue'),
);
const split = useSplitView();
const isWide = useIsWideViewport();
const route = useRoute();
const router = useRouter();
const showFilterModal = ref(false);

const { t } = useI18n();

const { activeGroupDaltonEnabled } = useGroups();

const categoryOptions = computed(() => [
  { label: t('tasks.filters.categories.all'), value: 'all' },
  { label: t('tasks.filters.categories.assignment'), value: 'assignment' },
  { label: t('tasks.filters.categories.exam'), value: 'exam' },
]);

const {
  user,
  loading,
  initialLoad,
  subjectFilter,
  allCourses,
  personalizationEnabled,
  showPersonalized,
  hiddenByCourses,
  hasAnyItems,
  showOldEntries,
  visibleCount,
  openedItemId,
  retainedTaskId,
  visibleItems,
  hasMoreItems,
  tab,
  typeFilter,
  openMenuId,
  showMore,
  onMenuAction,
  archiveItem,
  useListTransitions,
  canCreate,
  canStopSharing,
  canDelete,
  canAttachFiles,
  goTab,
  goType,
  isChecked,
  toggleCheck,
  completedByOthers,
  isPinned,
  triggerFileDrop,
  subjectOptions,
  resetFilters,
  openCreateForm,
  listLoadError,
  listQuery,
  reloadList,
} = useTasks();

const typeOptions = computed(() => [
  { label: t('tasks.filters.all_types'), value: '' },
  ...typesForCategory(tab.value, activeGroupDaltonEnabled.value).map(
    (type) => ({
      label: t(`tasks.types.${type}`),
      value: type,
    }),
  ),
]);

const emptyListMessage = computed(() => {
  if (hasActiveFilters.value) {
    return canCreate.value
      ? t('tasks.empty.description_filtered')
      : t('tasks.empty.description_filtered_read_only');
  }
  return canCreate.value
    ? t('tasks.empty.description')
    : t('tasks.empty.description_read_only');
});

const detailKey = computed(() =>
  split.value ? (openedItemId.value ?? undefined) : undefined,
);

// An opened task URL steps back to the list once that task is archived or deleted;
// a broken link that never loaded stays on screen so its not-found state can show.
const activeTaskRoute = computed(() => {
  const id = route.params.taskId;
  return split.value && typeof id === 'string' && retainedTaskId.value === id
    ? id
    : null;
});
watch(activeTaskRoute, (current, previous) => {
  if (previous && !current && route.params.taskId === previous && split.value) {
    void router.replace({
      name: 'group-tasks',
      params: { groupId: route.params.groupId },
      query: listQuery.value,
    });
  }
});

const groupId = useGroupPageId();
const { rows } = useDueSections(groupId, visibleItems, isPinned);

const selectedCategory = computed({
  get: () => tab.value,
  set: (category: string) => {
    if (isValidCategoryTab(category)) goTab(category);
  },
});

const selectedType = computed({
  get: () => typeFilter.value,
  set: (type: string) => {
    goType(isValidTaskType(type) ? type : '');
  },
});

const hasActiveFilters = computed(
  () =>
    tab.value !== 'all' ||
    typeFilter.value !== '' ||
    subjectFilter.value !== '' ||
    showOldEntries.value ||
    (personalizationEnabled.value && allCourses.value),
);

const showFilters = computed(
  () => !initialLoad.value && (hasAnyItems.value || hasActiveFilters.value),
);

watch(showFilters, (shown) => {
  if (!shown) showFilterModal.value = false;
});

const { daltonTime, showDaltonBanner, dismissDaltonBanner, showDaltonTasks } =
  useDaltonBanner(typeFilter, showPersonalized, goTab, goType);

const personalizedNotice = useDismissibleNotice('personalizedTasks');

const showPersonalizedNotice = computed(
  () =>
    !personalizedNotice.isDismissed.value &&
    showPersonalized.value &&
    hiddenByCourses.value > 0 &&
    !initialLoad.value,
);

const listSpacing = computed(() => {
  if (showPersonalizedNotice.value) return 'mt-3';
  return showDaltonBanner.value ? 'mt-4' : 'mt-0';
});

// The Dalton type disappears with the setting, also for a link that chose it.
watch(
  [activeGroupDaltonEnabled, typeFilter],
  ([daltonEnabled, activeType]) => {
    if (!daltonEnabled && activeType === 'dalton') goType('');
  },
  { immediate: true },
);

// Kept alive while a task is open, so the page is where it was left on return.
// Taken before leaving: once the task replaced the list, the page is too short
// to still be scrolled that far.
let scrollTop = 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});
onActivated(() => {
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
});

const showSkeleton = computed(() => loading.value && initialLoad.value);
// Shown while loading too, so the list does not move down once it arrives.
const showFilterControls = computed(
  () => showSkeleton.value || showFilters.value,
);
const showFilterAction = computed(
  () => showFilterControls.value && !split.value,
);
// Enough rows to fill the tallest screens; the ones that don't fit wrap out
// of view.
const SKELETON_COUNT = 30;

// Stays in the flow while it folds away, so the rows below follow it up.
function collapseLeavingRow(el: Element, done: () => void) {
  if (!useListTransitions.value) done();
  else collapseHeight(el as HTMLElement, done);
}

// A heading that becomes the first sheds its spacing in step with the section
// collapsing above it, so the rows below move up along one curve. Off while
// the list swaps wholesale, as between tabs, where nothing collapses.
const headingSpacingStyle = computed(() =>
  useListTransitions.value
    ? { transition: collapseTransition('padding-top') }
    : undefined,
);

const {
  isEntering: isCardEntering,
  handleEntranceEnd: handleCardAnimationEnd,
  showWithoutEntrance: showCardsWithoutEntrance,
  settleAll: settleCardEntrance,
} = useCardEntrance(
  computed(() => visibleItems.value.map((item) => item.id)),
  showSkeleton,
);

// Every task is loaded already, so the next page is only rendered once the
// list's end comes within a screen's height, before it is reached.
const pageEnd = useTemplateRef<HTMLElement>('pageEnd');
useIntersectionObserver(
  pageEnd,
  ([entry]) => {
    if (!entry?.isIntersecting) return;
    showCardsWithoutEntrance(showMore().map((item) => item.id));
  },
  { rootMargin: '0px 0px 100% 0px' },
);

// Returning puts the page's nodes back into the document, which would restart
// the entrance of cards that had not settled yet when a task was opened.
onDeactivated(settleCardEntrance);
</script>

<template>
  <BaseSplitView
    :detail-key="detailKey"
    :pending-detail="split && showSkeleton"
    narrow-pane="list"
    expandable
  >
    <div class="flex flex-1 flex-col p-4">
      <AppPageActions
        v-if="showFilterAction || showOldEntries"
        v-slot="{ size }"
      >
        <!-- Docked there is no room for the label, and a tooltip never opens on
           a touch device, so the active state has to read from the button
           itself: an action-coloured pill fills it while a filter is on. -->
        <BaseTooltip
          v-if="showFilterAction"
          :content="t('tasks.filters.title')"
          placement="top"
        >
          <BaseButton
            variant="glass"
            :highlighted="hasActiveFilters"
            :size="size"
            :aria-label="
              hasActiveFilters
                ? t('tasks.filters.title_active')
                : t('tasks.filters.title')
            "
            :icon="ListFilter"
            @click="showFilterModal = true"
          />
        </BaseTooltip>
        <!-- Whoever looks through what is over may have missed it. -->
        <BaseButton
          v-if="showOldEntries"
          variant="glass"
          :size="size"
          @click="router.push(recapRoute(groupId))"
        >
          {{ t('recap.title') }}
        </BaseButton>
      </AppPageActions>

      <div
        v-if="showFilterControls"
        class="mx-auto mb-4 flex w-full max-w-192 items-start gap-1"
      >
        <TaskQuickFilters
          v-model:category="selectedCategory"
          v-model:type="selectedType"
          v-model:archived="showOldEntries"
          v-model:all-courses="allCourses"
          :personalization-enabled="personalizationEnabled"
          :dalton-enabled="activeGroupDaltonEnabled"
          class="min-w-0 flex-1"
        />
        <!-- The column beside a task is too narrow on a tablet for its name. -->
        <BaseTooltip
          v-if="split"
          :content="t('tasks.filters.title')"
          :disabled="isWide"
          placement="bottom"
        >
          <BaseButton
            size="sm"
            surface
            :variant="hasActiveFilters ? 'action' : 'ghost'"
            :icon="ListFilter"
            :aria-label="
              hasActiveFilters
                ? t('tasks.filters.title_active')
                : t('tasks.filters.title')
            "
            @click="showFilterModal = true"
          >
            <template v-if="isWide" #default>
              {{ t('tasks.filters.title') }}
            </template>
          </BaseButton>
        </BaseTooltip>
      </div>

      <TaskDaltonBanner
        :show="showDaltonBanner"
        :time="daltonTime"
        class="w-full max-w-192 mx-auto"
        @dismiss="dismissDaltonBanner"
        @show-tasks="showDaltonTasks"
      />

      <CoursePersonalizedViewNotice
        :show="showPersonalizedNotice"
        class="w-full max-w-192 mx-auto"
        :class="{ 'mt-3': showDaltonBanner }"
        @dismiss="personalizedNotice.dismiss"
      />

      <!-- Opens up and tightens in step with the banners above it. -->
      <div
        class="relative flex w-full max-w-192 flex-1 flex-col gap-3 mx-auto transition-[margin-top] duration-500 ease-(--ease-settle)"
        :class="listSpacing"
      >
        <!-- Fills the space left below the header without making the page
           scroll. Rows that don't fit wrap into a clipped second column, so
           only whole rows show. -->
        <TaskSkeleton
          v-if="showSkeleton"
          :count="SKELETON_COUNT"
          class="grow basis-0 flex-wrap overflow-hidden"
        />

        <TransitionGroup
          v-if="!showSkeleton && !listLoadError"
          :css="useListTransitions"
          name="task-list"
          tag="div"
          class="flex flex-col relative max-md:-mx-4"
          @leave="collapseLeavingRow"
        >
          <!-- A heading or separator is its own row with its own key, so it
             folds away on its own when its task leaves or moves into another
             section. One element per fragment: the fragment's key prefixes the
             key Vue gives each branch, which stays unique that way. -->
          <template v-for="row in rows" :key="row.key">
            <h3
              v-if="row.kind === 'heading'"
              class="px-4 md:px-3 pb-2"
              :class="{
                'pt-6': !row.isFirst,
                'animate-enter': isCardEntering(row.taskId),
              }"
              :style="headingSpacingStyle"
            >
              {{ row.label }}
            </h3>
            <div
              v-else-if="row.kind === 'separator'"
              class="separator ml-12 mr-4 md:ml-11 md:mr-3"
              :class="{ 'animate-enter': isCardEntering(row.taskId) }"
            ></div>
            <TaskCard
              v-else
              :class="{ 'animate-enter': isCardEntering(row.task.id) }"
              :item="row.task"
              :selected="detailKey === row.task.id"
              :list-query="split ? listQuery : undefined"
              :show-category="tab === 'all'"
              :show-type="!typeFilter"
              :hide-due-date="row.hidesDueDate"
              :is-archive-view="showOldEntries"
              :is-checked="isChecked(row.task.id)"
              :completed-by-others="completedByOthers(row.task.id)"
              :is-pinned="isPinned(row.task.id)"
              :is-menu-open="openMenuId === row.task.id"
              :can-check="!!user"
              :can-attach-files="canAttachFiles"
              :can-stop-sharing="canStopSharing(row.task)"
              :can-delete="canDelete(row.task)"
              @toggle-check="toggleCheck(row.task)"
              @swipe="archiveItem(row.task)"
              @menu-action="(action) => onMenuAction(action, row.task)"
              @open-menu="openMenuId = row.task.id"
              @close-menu="openMenuId = null"
              @file-drop="(files) => triggerFileDrop(row.task, files)"
              @animationend="handleCardAnimationEnd($event, row.task.id)"
            />
          </template>
        </TransitionGroup>

        <BaseEmptyState
          v-if="!loading && listLoadError"
          class="flex-1"
          :primary-action="() => void reloadList()"
        >
          {{ t('tasks.errors.load') }}
          <template #message>{{
            t('common.errors.check_connection')
          }}</template>
          <template #primary-action-label>{{
            t('common.actions.retry')
          }}</template>
        </BaseEmptyState>

        <BaseEmptyState
          v-else-if="!loading && !visibleItems.length"
          class="flex-1"
          :icon="ListTodo"
          :primary-action="canCreate ? openCreateForm : undefined"
          :secondary-action="hasActiveFilters ? resetFilters : undefined"
        >
          {{ t('tasks.empty.title') }}
          <template #message>{{ emptyListMessage }}</template>
          <template #primary-action-label>{{
            t('tasks.actions.create')
          }}</template>
          <template #secondary-action-label>{{
            t('tasks.actions.reset_filters')
          }}</template>
        </BaseEmptyState>

        <!-- Replaced with every page: an observer only reports changes, and the
           end may still be in range after a page too short to reach past it.
           Out of the flow, so the list's gap does not open beneath it. -->
        <div
          v-if="hasMoreItems && !showSkeleton"
          ref="pageEnd"
          :key="visibleCount"
          aria-hidden="true"
          class="absolute inset-x-0 bottom-0"
        ></div>
      </div>

      <BaseModal
        :open="showFilterModal"
        sheet
        @cancel="showFilterModal = false"
      >
        <template #title>
          {{ t('tasks.filters.title') }}
        </template>

        <template #content>
          <div class="-mx-4 flex flex-col [--list-inset:--spacing(4)]">
            <BaseList
              v-model="selectedCategory"
              select
              :options="categoryOptions"
              :title="t('tasks.fields.category')"
            >
              <template #label>
                {{ t('tasks.fields.category') }}
              </template>
            </BaseList>

            <BaseList
              v-model="selectedType"
              select
              :options="typeOptions"
              :title="t('tasks.fields.type')"
            >
              <template #label>
                {{ t('tasks.fields.type') }}
              </template>
            </BaseList>

            <BaseList
              v-model="subjectFilter"
              select
              :options="subjectOptions"
              :title="t('tasks.fields.subject')"
            >
              <template #label>
                {{ t('tasks.fields.subject') }}
              </template>
            </BaseList>

            <BaseList
              v-if="personalizationEnabled"
              v-model:checked="allCourses"
              toggle
            >
              <template #label>
                {{ t('tasks.filters.all_courses') }}
              </template>
            </BaseList>

            <BaseList
              v-model:checked="showOldEntries"
              toggle
              :separator="false"
            >
              <template #label>
                {{ t('tasks.filters.archive') }}
              </template>
            </BaseList>
          </div>
        </template>
      </BaseModal>
    </div>
    <template #detail><TaskDetailPage embedded /></template>
  </BaseSplitView>
</template>

<style scoped>
.task-list-leave-active {
  animation: none !important;
}

.task-list-move {
  transition: transform 0.5s cubic-bezier(0.25, 1, 0.5, 1);
}
</style>
