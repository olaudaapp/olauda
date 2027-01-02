<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { useLongPress } from '@/common/composables/useLongPress';
import { CheckIcon, NoteIcon } from '@/common/icons';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import type { Lesson, LessonFreeTime } from '@/modules/schedule/types';
import { replacedInLesson } from '@/modules/schedule/utils/lesson';

const emit = defineEmits<{
  (e: 'select', lesson: Lesson, event?: MouseEvent): void;
  (e: 'contextmenu', lesson: Lesson, event: MouseEvent): void;
}>();

const props = defineProps<{
  lesson: Lesson;
  /** Shares its cell with parallel courses, which leaves less room for each. */
  isStacked?: boolean;
  /** Rounds its card all around instead of joining it to the ones beside it. */
  standsApart?: boolean;
  /** Makes the card a link to this route, in place of emitting `select`. */
  to?: RouteLocationRaw;
  /** Open beside the schedule, as in a split view. */
  isOpen?: boolean;
  isClickable?: boolean;
  isMuted?: boolean;
  isSelected?: boolean;
  singleSelect?: boolean;
  hasContextMenu?: boolean;
  periodLabel?: string;
  /**
   * Of the regular timetable rather than one of its weeks: names the course
   * even where it goes without saying, and its A or B week.
   */
  isTimetable?: boolean;
  /** Notes were taken in the lesson. */
  hasNotes?: boolean;
  /** How long it leaves the member free, being cancelled. */
  freeTime?: LessonFreeTime;
  /** The break it has somewhere between its periods, without saying when. */
  innerBreak?: string;
  getDisplayName: (lesson: Lesson) => string;
}>();

const { t } = useI18n();

const { handlers } = useLongPress(
  (event) => emit('contextmenu', props.lesson, event),
  { grow: '.js-lesson-card' },
);

const isButton = computed(() => props.isClickable && !props.to);

function onClick(event?: MouseEvent) {
  if (!isButton.value) return;

  emit('select', props.lesson, event);
}

/* A link activates on Enter by itself; preventing it would keep it from opening. */
function onKeyActivate(event: KeyboardEvent) {
  if (!isButton.value) return;

  event.preventDefault();
  onClick();
}

/** On the action color, for a lesson picked among others or open beside them. */
const isInverted = computed(
  () => props.isOpen || (props.isSelected && !props.singleSelect),
);

/** Marked with a check, as the one picked of those it runs parallel to. */
const isPicked = computed(() => props.isSelected && props.singleSelect);

const strongText = computed(() =>
  isInverted.value ? 'text-on-action' : 'text-on-ghost',
);

const mutedText = computed(() =>
  isInverted.value ? 'text-on-action-muted' : 'text-on-ghost-muted',
);

const surface = computed(() => {
  if (isInverted.value) return 'bg-action';
  if (props.isSelected) return 'bg-ghost-press';
  return props.isMuted ? '' : 'bg-ghost-hover';
});

const replaced = computed(() =>
  replacedInLesson(props.lesson, props.getDisplayName),
);

const courseIsImplied = useImpliedCourse(() => ({
  subjectId: props.lesson.subjectId,
  courseId: props.lesson.courseId,
}));

const shownCourse = computed(() =>
  courseIsImplied.value && !props.isTimetable
    ? undefined
    : props.lesson.courseName,
);

const showsCourseCount = computed(() => (props.lesson.courseCount ?? 0) > 1);
const courseCountLabel = computed(() =>
  t('courses.count', props.lesson.courseCount ?? 0),
);

/** Goes without saying in one of its weeks. */
const shownAbWeek = computed(() =>
  props.isTimetable ? props.lesson.abWeek : undefined,
);

/** Beside the name, unless a course already takes that room. */
const marksCancelledInTitle = computed(
  () => props.lesson.cancelled && !shownCourse.value && !showsCourseCount.value,
);

const showsRoom = computed(
  () =>
    !props.lesson.cancelled &&
    (Boolean(props.lesson.room) || replaced.value.isRoomChanged),
);

const hasDetails = computed(
  () =>
    !!shownCourse.value ||
    (props.lesson.cancelled &&
      (!marksCancelledInTitle.value || !!props.freeTime)) ||
    showsRoom.value ||
    !!props.innerBreak ||
    !!props.periodLabel ||
    isPicked.value,
);
</script>

<!-- What the now line has to leave out is marked with `data-now-clear`. -->
<template>
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    class="js-lesson-card relative flex h-full flex-1 flex-col justify-start px-3 py-1.5 select-none focus-visible:-outline-offset-4 @3xs:px-4"
    :class="[
      surface,
      standsApart
        ? 'rounded-xl'
        : 'rounded-sm first-of-type:rounded-t-xl last-of-type:rounded-b-xl',
      { '@3xs:py-2': !isStacked },
      isClickable || to ? 'cursor-pointer' : '',
      (isClickable || to) && !isInverted ? 'hover-overlay' : '',
      hasContextMenu ? 'long-press-target' : '',
    ]"
    :role="isButton ? 'button' : undefined"
    :tabindex="isButton ? 0 : undefined"
    :aria-pressed="isButton ? isSelected : undefined"
    v-on="hasContextMenu ? handlers : {}"
    @click.stop="onClick"
    @keydown.enter.space.self="onKeyActivate"
  >
    <div
      class="flex items-center gap-2 text-base @max-3xs:items-start"
      :class="[
        { '@3xs:text-lg/6': !isStacked },
        isMuted ? 'font-medium' : 'font-semibold',
        lesson.cancelled || isMuted ? mutedText : strongText,
      ]"
    >
      <!-- In a narrow card of its own cell, the name may take a second line. -->
      <span
        class="min-w-0 truncate"
        :class="
          !isStacked &&
          '@max-3xs:line-clamp-2 @max-3xs:hyphens-auto @max-3xs:whitespace-normal'
        "
        data-now-clear
      >
        <span
          v-if="replaced.name"
          class="mr-1 font-normal line-through"
          :class="mutedText"
        >
          {{ replaced.name }}
        </span>
        {{ getDisplayName(lesson) }}
      </span>
      <span
        v-if="marksCancelledInTitle"
        class="shrink-0 text-danger"
        data-now-clear
      >
        {{ t('schedule.cancelled') }}
      </span>

      <!-- Last in its row, it keeps the same distance to the side as to the top. -->
      <BaseTooltip
        v-if="hasNotes"
        :content="t('schedule.lesson.has_notes')"
        placement="bottom"
        class="ml-auto shrink-0"
        :class="[
          mutedText,
          {
            '-mr-2': !shownCourse && !showsCourseCount,
            '@max-3xs:-mr-2': !showsCourseCount,
          },
        ]"
        data-now-clear
      >
        <NoteIcon
          :size="20"
          role="img"
          :aria-label="t('schedule.lesson.has_notes')"
        />
      </BaseTooltip>
      <BaseTooltip
        v-if="showsCourseCount"
        :content="courseCountLabel"
        placement="bottom"
        class="text-sm shrink-0 px-2.5 py-0.5 rounded-full max-w-full"
        :class="[
          isInverted
            ? 'text-on-action-muted bg-action-hover'
            : 'bg-ghost-hover text-on-ghost-muted',
          { 'ml-auto': !hasNotes },
        ]"
        data-now-clear
      >
        <span aria-hidden="true">{{ lesson.courseCount }}</span>
        <span class="sr-only">{{ courseCountLabel }}</span>
      </BaseTooltip>
      <span
        v-else-if="shownCourse"
        class="min-w-0 max-w-[55%] truncate font-normal @max-3xs:hidden"
        :class="[mutedText, { 'ml-auto': !hasNotes }]"
        data-now-clear
      >
        {{ shownCourse }}
      </span>
      <span
        v-if="shownAbWeek"
        class="shrink-0"
        :class="
          !hasNotes &&
          !showsCourseCount &&
          (shownCourse ? '@max-3xs:ml-auto' : 'ml-auto')
        "
      >
        <span aria-hidden="true">{{ shownAbWeek }}</span>
        <span class="sr-only">{{
          t(`schedule.ab_weeks.options.${shownAbWeek}`)
        }}</span>
      </span>
      <CheckIcon
        v-if="isPicked"
        :size="20"
        :stroke-width="3"
        class="shrink-0 text-accent @3xs:hidden"
        :class="{ 'ml-auto': !hasNotes && !showsCourseCount && !shownAbWeek }"
      />
    </div>

    <div
      v-if="hasDetails"
      class="flex items-center gap-x-3 text-sm @max-3xs:flex-wrap"
      :class="[mutedText, { '@3xs:text-base/5': !isStacked }]"
    >
      <!-- A narrow card leaves its first line to the name alone. -->
      <span
        v-if="shownCourse"
        class="min-w-0 truncate @3xs:hidden"
        data-now-clear
      >
        {{ shownCourse }}
      </span>
      <template v-if="lesson.cancelled">
        <span
          v-if="!marksCancelledInTitle"
          class="shrink-0 font-medium text-danger"
          data-now-clear
        >
          {{ t('schedule.cancelled') }}
        </span>
        <span
          v-if="freeTime"
          class="min-w-0 truncate"
          :class="freeTime.isNow ? 'font-medium text-accent' : strongText"
          data-now-clear
        >
          {{ freeTime.text }}
        </span>
      </template>
      <span v-else-if="showsRoom" class="min-w-0 truncate" data-now-clear>
        <template v-if="replaced.isRoomChanged">
          <span class="mr-2 line-through">{{ replaced.room }}</span>
          <span class="font-medium" :class="strongText">{{ lesson.room }}</span>
        </template>
        <template v-else>{{ lesson.room }}</template>
      </span>
      <span v-if="innerBreak" class="shrink-0" data-now-clear>
        {{ innerBreak }}
      </span>
      <span v-if="periodLabel" class="ml-auto shrink-0" data-now-clear>
        {{ periodLabel }}
      </span>
      <CheckIcon
        v-if="isPicked"
        :size="20"
        :stroke-width="3"
        class="shrink-0 text-accent @max-3xs:hidden"
        :class="{ 'ml-auto': !periodLabel }"
      />
    </div>

    <BaseContextMenuArea v-if="hasContextMenu" />
  </component>
</template>
