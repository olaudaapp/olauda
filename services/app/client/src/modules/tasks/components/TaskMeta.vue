<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import type { Task } from '@/modules/tasks/types';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import { useGroups } from '@/modules/groups/composables/useGroups';

const props = withDefaults(
  defineProps<{
    item: Task;
    /** The task's group, whose time zone names the day it is due. */
    groupId: string;
    /** Redundant under a tab that holds a single category. */
    showCategory?: boolean;
    /** Redundant under a filter that holds a single type. */
    showType?: boolean;
    hideDueDate?: boolean;
  }>(),
  { showCategory: false, showType: true },
);

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);

const courseIsImplied = useImpliedCourse(() => props.item);
const kindLabel = computed(() => {
  if (props.item.type) {
    return props.showType ? t(`tasks.types.${props.item.type}`) : null;
  }
  return props.showCategory
    ? t(`tasks.categories.${props.item.category}`)
    : null;
});
const leadingParts = computed(() => [
  formatSubjectDisplay(
    props.item.subjectName,
    courseIsImplied.value ? null : props.item.courseName,
    t,
    te,
  ),
  ...(kindLabel.value ? [kindLabel.value] : []),
]);
const isPhoneViewport = useIsPhoneViewport();
const { timeZoneOf } = useGroups();
const dueDate = computed(() =>
  formatDueDate(
    new Date(props.item.dueDate),
    i18n.locale.value,
    isPhoneViewport.value ? 'short' : 'long',
    timeZoneOf(props.groupId),
  ),
);
</script>

<template>
  <div
    class="@container text-on-ghost-muted flex sm:flex-wrap justify-between gap-x-2 text-base"
  >
    <span class="min-w-0 truncate sm:w-full @xs:w-auto">{{
      leadingParts.join(' • ')
    }}</span>
    <span v-if="!hideDueDate" class="shrink-0">{{ dueDate }}</span>
  </div>
</template>
