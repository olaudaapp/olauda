<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { Clock, Plus } from '@lucide/vue';
import ScheduleLessonItem from './ScheduleLessonItem.vue';
import type { Lesson } from '@/modules/schedule/types';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';

const props = withDefaults(
  defineProps<{
    group: Lesson[];
    isActive?: boolean;
    /** Where each lesson's card links to, for cards that open the lesson. */
    lessonRoute?: (lesson: Lesson) => RouteLocationRaw;
    /** Accents the card of the lesson whose route is open. */
    marksCurrentLesson?: boolean;
    /** Whether notes were taken in the lesson, which its card then shows. */
    lessonHasNotes?: (lesson: Lesson) => boolean;
    /** Every lesson of the cell, or only those the predicate accepts. */
    isClickable?: boolean | ((lesson: Lesson) => boolean);
    /** Non-selectable context lessons rendered quietly behind selectable ones. */
    isMuted?: boolean | ((lesson: Lesson) => boolean);
    hasContextMenu?: boolean | ((lesson: Lesson) => boolean);
    /** Matches a lesson by its own id or the id it was expanded from. */
    selectedLessonIds?: ReadonlySet<string>;
    singleSelect?: boolean;
    canAddLesson?: boolean;
    /** When the cell takes place, for a day whose times differ from the rows'. */
    time?: string | null;
    getDisplayName: (lesson: Lesson) => string;
  }>(),
  {
    time: null,
    isActive: false,
    lessonRoute: undefined,
    marksCurrentLesson: false,
    lessonHasNotes: undefined,
    isClickable: false,
    isMuted: false,
    hasContextMenu: false,
    selectedLessonIds: undefined,
    singleSelect: false,
    canAddLesson: false,
  },
);

const emit = defineEmits<{
  (e: 'select-lesson', lesson: Lesson, event?: MouseEvent): void;
  (e: 'contextmenu-lesson', lesson: Lesson, event: MouseEvent): void;
  (e: 'add-lesson'): void;
}>();

const { t } = useI18n();

const groupRange = computed(() => lessonsSlotRange(props.group));

const isLessonClickable = (lesson: Lesson) =>
  typeof props.isClickable === 'function'
    ? props.isClickable(lesson)
    : props.isClickable;

const isLessonMuted = (lesson: Lesson) =>
  typeof props.isMuted === 'function' ? props.isMuted(lesson) : props.isMuted;

const lessonHasContextMenu = (lesson: Lesson) =>
  typeof props.hasContextMenu === 'function'
    ? props.hasContextMenu(lesson)
    : props.hasContextMenu;

const allMuted = computed(
  () => props.group.length > 0 && props.group.every(isLessonMuted),
);

const isLessonSelected = (lesson: Lesson) =>
  !!props.selectedLessonIds &&
  (props.selectedLessonIds.has(lesson.id) ||
    (!!lesson._originalId && props.selectedLessonIds.has(lesson._originalId)));

/*
 * A lesson filling only part of the cell's slots names its own, since the
 * cell's height no longer tells when it takes place.
 */
const periodLabel = (lesson: Lesson) => {
  const { firstSlot, lastSlot } = lessonsSlotRange([lesson]);
  if (
    firstSlot === groupRange.value.firstSlot &&
    lastSlot === groupRange.value.lastSlot
  ) {
    return undefined;
  }
  return firstSlot === lastSlot
    ? t('schedule.period', { slot: firstSlot })
    : t('schedule.periods', { first: firstSlot, last: lastSlot });
};
</script>

<template>
  <div
    class="group rounded-lg border flex flex-col overflow-hidden z-[2]"
    :class="[
      allMuted
        ? 'border-dashed border-ghost-border shadow-none'
        : 'bg-surface border-ghost-border shadow-input',
      { 'highlight-active bg-action! border-action!': isActive },
    ]"
  >
    <span
      v-if="time"
      class="flex items-center gap-1 px-2 max-xs:px-2.5 pt-1 text-xs font-medium tabular-nums text-on-ghost-muted group-[.highlight-active]:text-on-action-muted!"
    >
      <Clock :size="12" aria-hidden="true" />
      {{ time }}
    </span>

    <ScheduleLessonItem
      v-for="(lesson, index) in group"
      :key="index"
      :lesson="lesson"
      :has-border="index < group.length - 1"
      :period-label="periodLabel(lesson)"
      :to="lessonRoute?.(lesson)"
      :marks-current="marksCurrentLesson"
      :has-notes="lessonHasNotes?.(lesson) ?? false"
      :is-clickable="isLessonClickable(lesson)"
      :is-muted="isLessonMuted(lesson)"
      :has-context-menu="lessonHasContextMenu(lesson)"
      :is-selected="isLessonSelected(lesson)"
      :single-select="singleSelect"
      :get-display-name="getDisplayName"
      @select="(l, ev) => emit('select-lesson', l, ev)"
      @contextmenu="(l, ev) => emit('contextmenu-lesson', l, ev)"
    />

    <!-- Courses of a year run in parallel, so a taken slot still takes more. -->
    <button
      v-if="canAddLesson"
      type="button"
      class="flex items-center justify-center gap-1 py-1 border-t border-dashed border-ghost-border text-on-ghost-muted hover:text-action hover:bg-action/5 transition-colors cursor-pointer"
      @click.stop="emit('add-lesson')"
    >
      <Plus :size="16" />
    </button>
  </div>
</template>
