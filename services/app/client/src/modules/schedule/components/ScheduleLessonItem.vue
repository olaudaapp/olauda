<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { useLongPress } from '@/common/composables/useLongPress';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import type { Lesson } from '@/modules/schedule/types';
import { Check, NotebookText } from '@lucide/vue';

const emit = defineEmits<{
  (e: 'select', lesson: Lesson, event?: MouseEvent): void;
  (e: 'contextmenu', lesson: Lesson, event: MouseEvent): void;
}>();

const props = withDefaults(
  defineProps<{
    lesson: Lesson;
    hasBorder: boolean;
    /** Makes the card a link to this route, in place of emitting `select`. */
    to?: RouteLocationRaw;
    /** Accents the card while its link is the open route, as beside it in a split view. */
    marksCurrent?: boolean;
    isClickable?: boolean;
    isMuted?: boolean;
    isSelected?: boolean;
    singleSelect?: boolean;
    hasContextMenu?: boolean;
    periodLabel?: string;
    /** Notes were taken in the lesson. */
    hasNotes?: boolean;
    getDisplayName: (lesson: Lesson) => string;
  }>(),
  {
    to: undefined,
    marksCurrent: false,
    isClickable: false,
    isMuted: false,
    isSelected: false,
    singleSelect: false,
    hasContextMenu: false,
    periodLabel: undefined,
    hasNotes: false,
  },
);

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

const strongText = computed(() => [
  props.isSelected && !props.singleSelect ? 'text-on-action' : 'text-on-ghost',
  'group-[.highlight-active]:text-on-action!',
]);

const mutedText = computed(() => [
  props.isSelected && !props.singleSelect
    ? 'text-on-action-muted'
    : 'text-on-ghost-muted',
  'group-[.highlight-active]:text-on-action-muted!',
]);

/* A cancelled lesson shows only that it is cancelled, not what else changed. */
const shownOriginal = computed(() =>
  props.lesson.cancelled ? undefined : props.lesson._original,
);

const originalName = computed(() => {
  if (!shownOriginal.value) return undefined;
  const name = props.getDisplayName(shownOriginal.value);
  return name === props.getDisplayName(props.lesson) ? undefined : name;
});

const courseIsImplied = useImpliedCourse(() => ({
  subjectId: props.lesson.subjectId,
  courseId: props.lesson.courseId,
}));

const roomChanged = computed(
  () => !!shownOriginal.value && props.lesson.room !== shownOriginal.value.room,
);

const showsRoom = computed(
  () =>
    !props.lesson.cancelled &&
    (Boolean(props.lesson.room) || roomChanged.value),
);
</script>

<template>
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    class="js-lesson-card relative flex-1 flex flex-col justify-start h-full first:rounded-t-[calc(var(--radius-lg)-1px)] last:rounded-b-[calc(var(--radius-lg)-1px)] px-3 py-1.5 select-none"
    :class="[
      marksCurrent
        ? 'aria-[current=page]:bg-accent/20 aria-[current=page]:inset-ring-2 aria-[current=page]:inset-ring-accent'
        : '',
      hasBorder
        ? 'border-b border-ghost-border group-[.highlight-active]:border-on-ghost-muted!'
        : '',
      isClickable || to
        ? 'cursor-pointer transition-colors duration-150 hover:bg-ghost-hover'
        : '',
      props.isSelected
        ? props.singleSelect
          ? 'bg-surface-highlight'
          : 'bg-action! text-on-action!'
        : '',
      hasContextMenu ? 'long-press-target' : '',
    ]"
    :role="isButton ? 'button' : undefined"
    :tabindex="isButton ? 0 : undefined"
    :aria-pressed="isButton ? isSelected : undefined"
    v-on="hasContextMenu ? handlers : {}"
    @click.stop="onClick"
    @keydown.enter.space.self="onKeyActivate"
  >
    <div>
      <div
        class="text-base whitespace-nowrap overflow-hidden text-ellipsis flex items-center"
        :class="[
          props.isMuted ? 'font-medium' : 'font-bold',
          lesson.cancelled || props.isMuted ? mutedText : strongText,
        ]"
      >
        <span class="flex-1 min-w-0 truncate">
          <template v-if="originalName">
            <span class="line-through font-normal mr-1" :class="mutedText">
              {{ originalName }}
            </span>
            <span class="font-bold" :class="strongText">
              {{ getDisplayName(lesson) }}
            </span>
          </template>
          <template v-else>
            {{ getDisplayName(lesson) }}
          </template>
        </span>

        <NotebookText
          v-if="hasNotes"
          :size="20"
          class="ml-1 shrink-0"
          :class="mutedText"
          role="img"
          :aria-label="t('schedule.lesson.has_notes')"
        />
        <span
          v-if="lesson.courseCount && lesson.courseCount > 1"
          class="text-sm shrink-0 inline-block px-2.5 py-0.5 ml-2 rounded-full font-semibold max-w-full group-[.highlight-active]:bg-on-action/15! group-[.highlight-active]:text-on-action-muted!"
          :class="
            isSelected && !singleSelect
              ? 'text-on-action-muted bg-on-action/15'
              : 'bg-ghost-hover text-on-ghost-muted'
          "
        >
          {{ lesson.courseCount }}
        </span>
        <span
          v-else-if="lesson.courseName && !courseIsImplied"
          class="font-normal truncate ml-1 min-w-0 max-w-[55%]"
          :class="mutedText"
        >
          {{ lesson.courseName }}
        </span>
      </div>

      <div
        v-if="
          lesson.cancelled ||
          showsRoom ||
          periodLabel ||
          (isSelected && singleSelect)
        "
        class="flex justify-between text-sm"
        :class="mutedText"
      >
        <span
          v-if="lesson.cancelled"
          class="text-danger font-semibold group-[.highlight-active]:text-danger!"
        >
          {{ t('schedule.cancelled') }}
        </span>
        <span v-else-if="showsRoom" class="inline-flex gap-1 items-center">
          <template v-if="roomChanged">
            <span class="line-through font-normal mr-1" :class="mutedText">
              {{ shownOriginal?.room }}
            </span>
            <span class="font-bold" :class="strongText">
              {{ lesson.room }}
            </span>
          </template>
          <template v-else>
            {{ lesson.room }}
          </template>
        </span>
        <span v-if="periodLabel" class="shrink-0 ml-auto pl-2">
          {{ periodLabel }}
        </span>
        <Check
          v-if="isSelected && singleSelect"
          :size="20"
          :stroke-width="3"
          class="text-accent shrink-0"
          :class="{ 'ml-auto': !periodLabel }"
        />
      </div>
    </div>

    <BaseContextMenuArea v-if="hasContextMenu" />
  </component>
</template>
