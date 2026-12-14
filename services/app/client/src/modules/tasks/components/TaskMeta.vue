<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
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
const { timeZoneOf } = useGroups();
const dueDates = computed(() => {
  const dueDate = new Date(props.item.dueDate);
  const timeZone = timeZoneOf(props.groupId);
  return {
    short: formatDueDate(dueDate, i18n.locale.value, 'short', timeZone),
    long: formatDueDate(dueDate, i18n.locale.value, 'long', timeZone),
  };
});
</script>

<template>
  <div
    class="@container text-on-ghost-muted flex justify-between gap-x-2 text-base"
  >
    <span class="min-w-0 truncate">{{ leadingParts.join(' • ') }}</span>
    <!-- The card's own width decides, not the screen's: split view halves it.
         The hidden one is display: none, so screen readers read one date. -->
    <template v-if="!hideDueDate">
      <span class="shrink-0 @md:hidden">{{ dueDates.short }}</span>
      <span class="shrink-0 @max-md:hidden">{{ dueDates.long }}</span>
    </template>
  </div>
</template>
