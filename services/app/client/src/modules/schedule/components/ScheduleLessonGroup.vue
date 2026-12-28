<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { Clock, Plus } from '@lucide/vue';
import ScheduleLessonItem from './ScheduleLessonItem.vue';
import type { Lesson, LessonFreeTime } from '@/modules/schedule/types';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';

const props = withDefaults(
  defineProps<{
    group: Lesson[];
    /** Where each lesson's card links to, for cards that open the lesson. */
    lessonRoute?: (lesson: Lesson) => RouteLocationRaw;
    /** The lesson open beside the schedule, whose card stands out. */
    openLessonId?: string;
    /**
     * Now is in the cell's lessons, which an outline around all of them shows.
     * Parallel courses need it: a line would run through only one of them.
     */
    isNow?: boolean;
    /** Whether notes were taken in the lesson, which its card then shows. */
    lessonHasNotes?: (lesson: Lesson) => boolean;
    /** How long a cancelled lesson leaves the member free, if it does. */
    lessonFreeTime?: (lesson: Lesson) => LessonFreeTime | undefined;
    /** The break a lesson has somewhere between its periods. */
    lessonBreak?: (lesson: Lesson) => string | undefined;
    /** Every lesson of the cell, or only those the predicate accepts. */
    isClickable?: boolean | ((lesson: Lesson) => boolean);
    /** Non-selectable context lessons rendered quietly behind selectable ones. */
    isMuted?: boolean | ((lesson: Lesson) => boolean);
    hasContextMenu?: boolean | ((lesson: Lesson) => boolean);
    /** Matches a lesson by its own id or the id it was expanded from. */
    selectedLessonIds?: ReadonlySet<string>;
    singleSelect?: boolean;
    /**
     * The regular timetable rather than one of its weeks: every course is
     * named, also the member's own, and lessons say which of A and B weeks
     * they take place in.
     */
    isTimetable?: boolean;
    canAddLesson?: boolean;
    /** When the cell takes place, for a day whose times differ from the rows'. */
    time?: string | null;
    getDisplayName: (lesson: Lesson) => string;
  }>(),
  {
    time: null,
    isClickable: false,
    isMuted: false,
    hasContextMenu: false,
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

/** Muted lessons have no card, so the others no longer join up to one block. */
const standsApart = computed(() => props.group.some(isLessonMuted));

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
    class="@container z-[2] flex flex-col gap-0.5 rounded-xl"
    :class="{ 'outline-2 outline-offset-2 outline-accent': isNow }"
  >
    <span
      v-if="time"
      class="flex items-center gap-1 px-2 max-xs:px-2.5 pt-1 text-xs font-medium tabular-nums text-on-ghost-muted"
    >
      <Clock :size="12" aria-hidden="true" />
      {{ time }}
    </span>

    <ScheduleLessonItem
      v-for="(lesson, index) in group"
      :key="index"
      :lesson="lesson"
      :is-stacked="group.length > 1"
      :stands-apart="standsApart"
      :period-label="periodLabel(lesson)"
      :is-timetable="isTimetable"
      :to="lessonRoute?.(lesson)"
      :is-open="openLessonId === lesson.id"
      :free-time="lessonFreeTime?.(lesson)"
      :inner-break="lessonBreak?.(lesson)"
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
      :aria-label="t('schedule.actions.add_parallel_lesson')"
      class="flex items-center justify-center gap-1 py-1 rounded-xl border border-dashed border-ghost-border text-on-ghost-muted hover:text-action hover:bg-action/5 transition-colors cursor-pointer"
      @click.stop="emit('add-lesson')"
    >
      <Plus :size="16" />
    </button>
  </div>
</template>
