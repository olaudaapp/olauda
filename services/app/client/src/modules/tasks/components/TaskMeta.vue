<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import type { Task } from '@/modules/tasks/types';
import {
  formatDueDate,
  formatDueDay,
  type DueDateNameLength,
} from '@/modules/tasks/utils/dueDate';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import {
  useImpliedCourse,
  type CourseOfSubject,
} from '@/modules/courses/composables/useImpliedCourse';

const props = withDefaults(
  defineProps<{
    item: Pick<
      Task,
      'category' | 'type' | 'subjectName' | 'courseName' | 'dueDate'
    > &
      CourseOfSubject;
    /** The group's, which names the day the task is due. */
    timeZone: string;
    /** Redundant under a tab that holds a single category. */
    showCategory?: boolean;
    /** Redundant under a filter that holds a single type. */
    showType?: boolean;
    /** Redundant below the lesson it belongs to, unless of another course. */
    hideSubject?: boolean;
    hideDueDate?: boolean;
    /** Names the date itself, not how near it is, where one task is read closely. */
    exactDate?: boolean;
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
const subjectIsImplied = computed(
  () => props.hideSubject && (!props.item.courseId || courseIsImplied.value),
);
const leadingParts = computed(() => [
  ...(subjectIsImplied.value
    ? []
    : [
        formatSubjectDisplay(
          props.item.subjectName,
          courseIsImplied.value ? null : props.item.courseName,
          t,
          te,
        ),
      ]),
  ...(kindLabel.value ? [kindLabel.value] : []),
]);
const now = useMinuteClock();
const dueDateNamed = (length: DueDateNameLength) =>
  (props.exactDate ? formatDueDate : formatDueDay)(
    new Date(props.item.dueDate),
    i18n.locale.value,
    length,
    props.timeZone,
    now.value,
  );
// Apart from each other, so a tick of the clock renders nothing anew until
// one of the names changes.
const shortDueDate = computed(() => dueDateNamed('short'));
const longDueDate = computed(() => dueDateNamed('long'));
</script>

<template>
  <div
    class="@container text-on-ghost-muted flex justify-between gap-x-2 text-base"
  >
    <span class="min-w-0 truncate">{{ leadingParts.join(', ') }}</span>
    <!-- The card's own width decides, not the screen's: split view halves it.
         The hidden one is display: none, so screen readers read one date. -->
    <template v-if="!hideDueDate">
      <span class="shrink-0 @md:hidden">{{ shortDueDate }}</span>
      <span class="shrink-0 @max-md:hidden">{{ longDueDate }}</span>
    </template>
  </div>
</template>
