<script setup lang="ts">
import {
  computed,
  nextTick,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useEventListener } from '@vueuse/core';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { RedoIcon, UndoIcon } from '@/common/icons';
import { useLessonSelection } from '@/modules/groups/composables/useLessonSelection';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { LessonField, LessonFormTarget } from '@/modules/groups/types';
import { lessonsAt } from '@/modules/groups/utils/draftLessons';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useWeekFit } from '@/modules/schedule/composables/useWeekFit';
import type { AbWeeks, Lesson } from '@/modules/schedule/types';
import GroupAbWeeksField from './GroupAbWeeksField.vue';
import GroupSettingsScheduleEditor from './GroupSettingsScheduleEditor.vue';
import GroupSettingsScheduleLessonCard from './GroupSettingsScheduleLessonCard.vue';
import GroupSettingsScheduleLessonForm from './GroupSettingsScheduleLessonForm.vue';
import GroupSettingsScheduleSubjectMenu from './GroupSettingsScheduleSubjectMenu.vue';

/**
 * A schedule with everything to edit it, between what the page shows above and
 * the actions that finish it below. It stays where it is as editing starts and
 * ends: a free field offers its subjects, and a lesson is filled in on a card
 * beside it, or on a page of its own where only one day at a time has room.
 */
const props = withDefaults(
  defineProps<{
    draft: EditableScheduleDraft;
    subjectAdmin: ReturnType<typeof useSubjectAdmin>;
    editing?: boolean;
    /** The schedule is not known yet, so none is shown. */
    loading?: boolean;
  }>(),
  { editing: true },
);

const emit = defineEmits<{
  /** The times are to be edited, on a page of their own. */
  editTimes: [];
  /** A lesson is to be edited on a page of its own. */
  editLesson: [target: LessonFormTarget];
}>();

defineSlots<{
  header?(): unknown;
  /** What to do with the draft, beside undoing its changes. */
  actions?(): unknown;
}>();

/** The day shown where only one has room. */
const shownDay = defineModel<number>('day');

const { t } = useI18n();
const { schedulesCoursesIndividually } = useScheduleDisplay();
const { subjects } = props.subjectAdmin;
const { lessons, config, schoolDays, abWeeks, canUndo, canRedo } = props.draft;

const page = useTemplateRef('page');
const showsWeek = useWeekFit(page, () => schoolDays.value.length);
const isMobile = useIsMobileViewport();
/** Whether a card has room beside a lesson; a phone fits only a week of a day or two. */
const opensCard = computed(() => showsWeek.value && !isMobile.value);

const { selectedLessonIds, deselectAll, selectOnly, selectByClick, selectDay } =
  useLessonSelection(lessons);
const selectedIds = computed(() => new Set(selectedLessonIds.value));

/** The free field whose subject is being picked. */
const pickedField = shallowRef<LessonField | null>(null);
/** The one lesson being filled in, each in a form of its own. */
const openTarget = shallowRef<LessonFormTarget | null>(null);
const formKey = ref(0);
const lessonForm =
  useTemplateRef<InstanceType<typeof GroupSettingsScheduleLessonForm>>(
    'lessonForm',
  );
const activeField = computed(
  () =>
    pickedField.value ??
    (openTarget.value && !openTarget.value.id ? openTarget.value : null),
);
/** The lessons picked together, rather than one to fill in. */
const pickedCount = computed(() =>
  openTarget.value ? 0 : selectedLessonIds.value.length,
);

function clearSelection() {
  deselectAll();
  openTarget.value = null;
  pickedField.value = null;
}

watch(
  () => props.editing,
  (editing) => {
    if (!editing) clearSelection();
  },
);
watch(opensCard, clearSelection);

const elementOfField = ({ day, slot }: LessonField) =>
  page.value?.querySelector<HTMLElement>(`[data-field="${day}-${slot}"]`);
const elementOfLesson = (id: string | undefined) =>
  page.value?.querySelector<HTMLElement>(`[data-lesson-id="${id}"]`);

/** What the subjects or the lesson's form open at, found once it is drawn. */
const anchor = shallowRef<HTMLElement | null>(null);
watch(
  [pickedField, openTarget, lessons],
  () => {
    const target: LessonFormTarget | null =
      pickedField.value ?? openTarget.value;
    anchor.value =
      (target &&
        (target.id
          ? elementOfLesson(target.id)
          : // One still to be named, beside those it runs parallel to.
            (elementOfField(target) ??
            elementOfLesson(lessonsAt(lessons.value, target).at(-1)?.id)))) ??
      null;
  },
  { flush: 'post' },
);

const isOpen = ({ id, day, slot }: LessonFormTarget) =>
  !!openTarget.value &&
  openTarget.value.id === id &&
  openTarget.value.day === day &&
  openTarget.value.slot === slot;

/** Fills in a lesson, from the keyboard with the focus moving along. */
async function openLesson(target: LessonFormTarget, takesFocus = !target.id) {
  pickedField.value = null;
  if (!opensCard.value) {
    emit('editLesson', target);
    return;
  }
  if (target.id) selectOnly(target.id);
  else deselectAll();
  if (!isOpen(target)) {
    openTarget.value = target;
    formKey.value++;
  }
  if (!takesFocus) return;
  await nextTick();
  lessonForm.value?.focus();
}

function addLesson(field: LessonField) {
  clearSelection();
  pickedField.value = field;
}

/** With a card, what else there is to say of a new lesson follows right away. */
function onAdded(id: string) {
  pickedField.value = null;
  const lesson = lessons.value.find((added) => added.id === id);
  if (!lesson || !opensCard.value) return;
  const isFromKeyboard = !!document.activeElement?.matches(':focus-visible');
  void openLesson(lesson, isFromKeyboard);
}

function nameSubject() {
  if (pickedField.value) void openLesson(pickedField.value);
}

/** The field being filled in became a lesson, which the form goes on with. */
function showAdded(id: string) {
  if (!openTarget.value) return;
  openTarget.value = { ...openTarget.value, id };
  selectOnly(id);
}

function deleteLessons(ids: ReadonlySet<string>) {
  if (ids.size === 0) return;
  props.draft.deleteLessons(ids);
  // A lesson being filled in stays, unless it was one of them.
  const { id } = openTarget.value ?? {};
  if (!openTarget.value || (id && ids.has(id))) clearSelection();
}

// The form and the selection can name lessons the other draft does not have.
function undo() {
  props.draft.undo();
  clearSelection();
}

function redo() {
  props.draft.redo();
  clearSelection();
}

/**
 * An imported schedule can have A and B weeks without saying which one it is
 * now. Asked here once, so the answer can be seen and changed until saved.
 */
const showsAbWeeks = ref(false);
watch(
  () => props.editing && props.draft.asksForAbWeek.value,
  (asks) => {
    if (asks) showsAbWeeks.value = true;
  },
  { immediate: true },
);
watch(
  () => props.editing,
  (editing) => {
    if (!editing) showsAbWeeks.value = false;
  },
);

function setAbWeeks(changed: AbWeeks | null) {
  props.draft.editAbWeeks(changed);
  props.draft.finishEdit();
}

/**
 * A lesson opens right away; a modifier key picks several, without a card that
 * would cover the others.
 */
function onSelectLesson(lesson: Lesson, event?: MouseEvent) {
  if (!event?.shiftKey && !event?.ctrlKey && !event?.metaKey) {
    void openLesson(lesson, !event);
    return;
  }
  selectByClick(lesson.id, event);
  openTarget.value = null;
}

function onSelectDay(day: number, event?: MouseEvent) {
  selectDay(day, event);
  openTarget.value = null;
}

const TEXT_FIELDS = 'input, textarea, select';
const CARD = '[role="dialog"]';

useEventListener('keydown', (event: KeyboardEvent) => {
  if (!props.editing || event.defaultPrevented || hasOpenOverlay()) return;
  const focused = document.activeElement;
  if (event.key === 'Escape') {
    if (focused?.closest(CARD)) anchor.value?.focus();
    clearSelection();
    return;
  }
  // The card beside a lesson comes right after it.
  if (event.key === 'Tab' && !event.shiftKey && focused === anchor.value) {
    if (!lessonForm.value) return;
    event.preventDefault();
    lessonForm.value.focus();
    return;
  }
  if (focused?.matches(TEXT_FIELDS)) return;

  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    }
  } else if (
    (event.key === 'Delete' || event.key === 'Backspace') &&
    !focused?.closest(CARD)
  ) {
    deleteLessons(selectedIds.value);
  }
});

const KEEPS_SELECTION = `.js-lesson-card, button, a, input, select, textarea, [role="button"], label, ${CARD}`;

useEventListener('click', ({ target }: MouseEvent) => {
  if (hasOpenOverlay()) return;
  if (target instanceof Element && !target.closest(KEEPS_SELECTION)) {
    clearSelection();
  }
});
</script>

<template>
  <div
    ref="page"
    class="relative mx-auto flex w-full max-w-250 flex-1 flex-col"
  >
    <slot name="header" />

    <GroupAbWeeksField
      v-if="showsAbWeeks"
      :model-value="abWeeks"
      :school-days="schoolDays"
      class="mb-6 w-full max-w-form"
      @update:model-value="setAbWeeks"
    />

    <p v-if="loading" class="p-8 text-center">
      {{ t('common.states.loading') }}
    </p>
    <GroupSettingsScheduleEditor
      v-else-if="showsWeek !== null"
      :key="schoolDays.join()"
      v-model:day="shownDay"
      :lessons="lessons"
      :days="schoolDays"
      :subjects="subjects"
      :config="config"
      :single-day="!showsWeek"
      :is-editable="editing"
      :individual-courses="schedulesCoursesIndividually"
      :selected-lesson-ids="selectedIds"
      :active-field="activeField"
      @select-lesson="onSelectLesson"
      @select-day="onSelectDay"
      @select-time="emit('editTimes')"
      @add-lesson="addLesson"
    />

    <Transition name="fade-dropdown">
      <GroupSettingsScheduleLessonCard
        v-if="openTarget"
        :key="formKey"
        :lesson="anchor"
        :schedule="page"
        :label="t('schedule.editor.lesson')"
      >
        <GroupSettingsScheduleLessonForm
          ref="lessonForm"
          :target="openTarget"
          :draft="draft"
          :subject-admin="subjectAdmin"
          @added="showAdded"
          @remove="(id) => deleteLessons(new Set([id]))"
          @open="openLesson"
        />
      </GroupSettingsScheduleLessonCard>
    </Transition>

    <GroupSettingsScheduleSubjectMenu
      v-if="editing"
      :field="pickedField"
      :anchor="anchor"
      :draft="draft"
      :subject-admin="subjectAdmin"
      @added="onAdded"
      @name="nameSubject"
      @close="pickedField = null"
    />

    <Transition name="fade">
      <!-- Fields behind it can still be selected between its buttons. -->
      <BaseStickyActions v-if="editing" class="pointer-events-none">
        <div class="pointer-events-auto mr-auto flex gap-2">
          <BaseIconButton
            surface
            placement="top"
            :label="t('schedule.actions.undo')"
            :shortcut="['ctrl', 'z']"
            :icon="UndoIcon"
            :disabled="!canUndo"
            @click="undo"
          />
          <BaseIconButton
            surface
            placement="top"
            :label="t('schedule.actions.redo')"
            :shortcut="['ctrl', 'y']"
            :icon="RedoIcon"
            :disabled="!canRedo"
            @click="redo"
          />
        </div>

        <div
          class="pointer-events-auto flex items-center justify-end gap-2 max-md:min-w-0 max-md:flex-1 *:max-md:min-w-0 *:max-md:shrink! *:max-md:px-2"
        >
          <template v-if="pickedCount > 0">
            <BaseNumericText
              :value="t('schedule.editor.selected', { count: pickedCount })"
              class="px-2 text-sm font-semibold text-on-ghost"
            />
            <BaseButton variant="danger" @click="deleteLessons(selectedIds)">
              {{ t('common.actions.delete') }}
            </BaseButton>
          </template>
          <slot v-else name="actions" />
        </div>
      </BaseStickyActions>
    </Transition>
  </div>
</template>
