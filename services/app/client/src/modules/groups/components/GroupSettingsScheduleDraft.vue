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
import { Clock, ImageUp, Redo2, Trash2, Undo2 } from '@lucide/vue';
import { useEventListener } from '@vueuse/core';
import { hasOpenOverlay } from '@/common/composables/useOverlayLayer';
import { useIsWideViewport } from '@/common/composables/useViewport';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useLessonSelection } from '@/modules/groups/composables/useLessonSelection';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import { useScheduleDraftImport } from '@/modules/groups/composables/useScheduleDraftImport';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { LessonFormTarget } from '@/modules/groups/types';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { AbWeeks, Lesson } from '@/modules/schedule/types';
import GroupAbWeeksField from './GroupAbWeeksField.vue';
import GroupSettingsScheduleEditor from './GroupSettingsScheduleEditor.vue';
import GroupSettingsScheduleLessonForm from './GroupSettingsScheduleLessonForm.vue';
import GroupSettingsScheduleLessonMenu from './GroupSettingsScheduleLessonMenu.vue';

/**
 * A schedule with everything to edit it, between what the page shows above and
 * below. The same schedule stays on screen as editing starts and ends, making
 * room for the panel beside it. While editing, that panel stays too, so
 * selecting lessons never moves the schedule.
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
  /** A lesson is to be edited without room for the panel beside the schedule. */
  editLesson: [target: LessonFormTarget];
}>();

/** The day a phone shows. */
const shownDay = defineModel<number>('day');

const { t } = useI18n();
const hasPanel = useIsWideViewport();
const groupId = useGroupPageId();
const { usesAiProcessing } = useGroups();
const { schedulesCoursesIndividually, getDisplayName } = useScheduleDisplay();
const { subjects } = props.subjectAdmin;
const { lessons, config, schoolDays, abWeeks, canUndo, canRedo } = props.draft;

const { selectedLessonIds, deselectAll, selectOnly, selectByClick, selectDay } =
  useLessonSelection(lessons);
const selectedIds = computed(() => new Set(selectedLessonIds.value));

/** The one lesson or field the panel fills in, each in a form of its own. */
const panelTarget = shallowRef<LessonFormTarget | null>(null);
const panelKey = ref(0);
const lessonForm =
  useTemplateRef<InstanceType<typeof GroupSettingsScheduleLessonForm>>(
    'lessonForm',
  );
const activeField = computed(() =>
  panelTarget.value && !panelTarget.value.id ? panelTarget.value : null,
);
/** The lessons picked together, rather than one to fill in. */
const pickedCount = computed(() =>
  panelTarget.value ? 0 : selectedLessonIds.value.length,
);

function clearSelection() {
  deselectAll();
  panelTarget.value = null;
}

watch(
  () => props.editing,
  (editing) => {
    if (!editing) clearSelection();
  },
);

const isInPanel = ({ id, day, slot }: LessonFormTarget) =>
  !!panelTarget.value &&
  panelTarget.value.id === id &&
  panelTarget.value.day === day &&
  panelTarget.value.slot === slot;

function showInPanel(target: LessonFormTarget) {
  if (isInPanel(target)) return;
  panelTarget.value = target;
  panelKey.value++;
}

async function editLesson(target: LessonFormTarget) {
  if (!hasPanel.value) {
    emit('editLesson', target);
    return;
  }
  if (target.id) selectOnly(target.id);
  else deselectAll();
  showInPanel(target);
  if (target.id) return;
  await nextTick();
  lessonForm.value?.focus();
}

/** The field in the panel became a lesson, which the form goes on with. */
function showAdded(id: string) {
  if (!panelTarget.value) return;
  panelTarget.value = { ...panelTarget.value, id };
  selectOnly(id);
}

function deleteLessons(ids: ReadonlySet<string>) {
  if (ids.size === 0) return;
  props.draft.deleteLessons(ids);
  // A lesson being filled in stays, unless it was one of them.
  const { id } = panelTarget.value ?? {};
  if (!panelTarget.value || (id && ids.has(id))) clearSelection();
}

// The panel and the selection can name lessons the other draft does not have.
function undo() {
  props.draft.undo();
  clearSelection();
}

function redo() {
  props.draft.redo();
  clearSelection();
}

// Google Gemini reads the image, so only groups that use it can import one.
const canImportImage = computed(() => usesAiProcessing(groupId));
const { importing, importDraft } = useScheduleDraftImport(groupId);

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

async function importFromImage() {
  const imported = await importDraft(props.draft);
  if (!imported) return;
  props.draft.replace(imported);
  clearSelection();
}

/** Of what was picked, a single lesson is filled in and several act together. */
function showPicked() {
  const [id, ...others] = selectedLessonIds.value;
  const lesson = lessons.value.find((other) => other.id === id);
  if (hasPanel.value && lesson && others.length === 0) showInPanel(lesson);
  else panelTarget.value = null;
}

/** A lesson opens right away; a modifier key picks several. */
function onSelectLesson(lesson: Lesson, event?: MouseEvent) {
  if (!event?.shiftKey && !event?.ctrlKey && !event?.metaKey) {
    void editLesson(lesson);
    return;
  }
  selectByClick(lesson.id, event);
  showPicked();
}

function onSelectDay(day: number, event?: MouseEvent) {
  selectDay(day, event);
  showPicked();
}

const isMenuOpen = ref(false);
const menuPosition = ref<MenuAnchor | null>(null);
const menuLesson = shallowRef<Lesson | null>(null);
/** What the menu is about: its lesson, or all the picked ones it is one of. */
const menuIds = computed<ReadonlySet<string>>(() => {
  const id = menuLesson.value?.id;
  if (!id) return new Set();
  return selectedIds.value.has(id) ? selectedIds.value : new Set([id]);
});

function openLessonMenu(lesson: Lesson, event: MouseEvent) {
  menuLesson.value = lesson;
  menuPosition.value = menuAnchor(event);
  isMenuOpen.value = true;
}

function onMenuEdit() {
  isMenuOpen.value = false;
  if (menuLesson.value) void editLesson(menuLesson.value);
}

function onMenuAddParallel() {
  isMenuOpen.value = false;
  if (!menuLesson.value) return;
  const { day, slot } = menuLesson.value;
  void editLesson({ day, slot });
}

function onMenuRemove() {
  isMenuOpen.value = false;
  deleteLessons(menuIds.value);
}

const TEXT_FIELDS = 'input, textarea, select';
const PANEL = '[data-lesson-panel]';

useEventListener('keydown', (event: KeyboardEvent) => {
  if (!props.editing || event.defaultPrevented || hasOpenOverlay()) return;
  if (event.key === 'Escape') {
    clearSelection();
    return;
  }
  const focused = document.activeElement;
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
    !focused?.closest(PANEL)
  ) {
    deleteLessons(selectedIds.value);
  }
});

const KEEPS_SELECTION =
  '.js-lesson-card, [data-lesson-panel], button, a, input, select, textarea, [role="button"], label, [role="dialog"]';

useEventListener('click', ({ target }: MouseEvent) => {
  if (hasOpenOverlay()) return;
  if (target instanceof Element && !target.closest(KEEPS_SELECTION)) {
    clearSelection();
  }
});
</script>

<template>
  <div class="flex flex-1 justify-center">
    <div class="flex min-w-0 max-w-250 flex-1 flex-col">
      <slot name="header" />

      <div
        class="grid transition-[grid-template-rows,opacity] duration-(--duration-split-list) ease-(--ease-split-list) motion-reduce:transition-none"
        :class="
          editing ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        "
        :inert="!editing"
      >
        <div class="overflow-hidden min-h-0">
          <div
            class="flex flex-wrap items-center justify-between gap-2 mb-4 sm:p-1 sm:rounded-2xl sm:border border-ghost-border sm:bg-surface sm:shadow-input"
          >
            <div class="flex items-center gap-2">
              <BaseTooltip
                :content="t('schedule.actions.undo')"
                :shortcut="['ctrl', 'z']"
                placement="bottom"
              >
                <BaseButton
                  :icon="Undo2"
                  :aria-label="t('schedule.actions.undo')"
                  :disabled="!canUndo"
                  @click="undo"
                />
              </BaseTooltip>

              <BaseTooltip
                :content="t('schedule.actions.redo')"
                :shortcut="['ctrl', 'y']"
                placement="bottom"
              >
                <BaseButton
                  :icon="Redo2"
                  :aria-label="t('schedule.actions.redo')"
                  :disabled="!canRedo"
                  @click="redo"
                />
              </BaseTooltip>

              <BaseTooltip
                v-if="canImportImage"
                :content="t('schedule.actions.import_image')"
                placement="bottom"
              >
                <BaseButton
                  :icon="ImageUp"
                  :aria-label="t('schedule.actions.import_image')"
                  :disabled="importing"
                  @click="importFromImage"
                />
              </BaseTooltip>

              <BaseButton :icon="Clock" @click="emit('editTimes')">
                {{ t('schedule.config.title') }}
              </BaseButton>
            </div>

            <div
              v-if="!hasPanel && pickedCount > 0"
              class="flex items-center gap-2 sm:pl-3"
            >
              <BaseNumericText
                :value="t('schedule.editor.selected', { count: pickedCount })"
                class="text-sm font-semibold text-on-ghost"
              />
              <BaseButton :icon="Trash2" @click="deleteLessons(selectedIds)">
                {{ t('common.actions.delete') }}
              </BaseButton>
            </div>
          </div>
        </div>
      </div>

      <GroupAbWeeksField
        v-if="showsAbWeeks"
        :model-value="abWeeks"
        :school-days="schoolDays"
        class="mb-6 w-full max-w-120"
        @update:model-value="setAbWeeks"
      />

      <p v-if="loading" class="m-0 p-8 text-center text-on-ghost-muted">
        {{ t('common.states.loading') }}
      </p>
      <GroupSettingsScheduleEditor
        v-else
        :key="schoolDays.join()"
        v-model:day="shownDay"
        :lessons="lessons"
        :days="schoolDays"
        :subjects="subjects"
        :schedule-config="config"
        :is-editable="editing"
        :individual-courses="schedulesCoursesIndividually"
        :selected-lesson-ids="selectedIds"
        :active-field="activeField"
        :beside-panel="hasPanel"
        @select-lesson="onSelectLesson"
        @select-day="onSelectDay"
        @select-time="emit('editTimes')"
        @add-lesson="editLesson"
        @contextmenu-lesson="openLessonMenu"
      />

      <slot name="footer" />
    </div>

    <!-- Comes in from the side with editing, as the schedule narrows, or only
         moves over where the screen has room for both. -->
    <Transition
      enter-from-class="w-0! opacity-0"
      leave-to-class="w-0! opacity-0"
      enter-active-class="transition-[width,opacity] duration-(--duration-split-list) ease-(--ease-split-list) motion-reduce:transition-none"
      leave-active-class="transition-[width,opacity] duration-(--duration-split-list) ease-(--ease-split-list) motion-reduce:transition-none"
    >
      <div v-if="hasPanel && editing" class="w-78 shrink-0 xl:w-86">
        <section
          data-lesson-panel
          class="sticky top-[calc(var(--header-height)+--spacing(4))] ml-6 w-72 rounded-2xl border border-ghost-border bg-surface p-4 xl:w-80"
          :aria-label="t('schedule.editor.lesson')"
        >
          <GroupSettingsScheduleLessonForm
            v-if="panelTarget"
            :key="panelKey"
            ref="lessonForm"
            :target="panelTarget"
            :draft="draft"
            :subject-admin="subjectAdmin"
            @added="showAdded"
            @remove="(id) => deleteLessons(new Set([id]))"
            @add-parallel="editLesson"
          />
          <template v-else-if="pickedCount > 0">
            <h3 class="mb-3">
              <BaseNumericText
                :value="t('schedule.editor.selected', { count: pickedCount })"
              />
            </h3>
            <BaseButton
              variant="danger"
              :icon="Trash2"
              @click="deleteLessons(selectedIds)"
            >
              {{ t('schedule.actions.delete_lessons') }}
            </BaseButton>
          </template>
          <p v-else class="m-0 text-sm text-on-ghost-muted">
            {{ t('schedule.editor.no_selection') }}
          </p>
        </section>
      </div>
    </Transition>

    <GroupSettingsScheduleLessonMenu
      :open="isMenuOpen"
      :anchor="menuPosition"
      :title="menuLesson ? getDisplayName(menuLesson) : undefined"
      :several="menuIds.size > 1"
      @edit="onMenuEdit"
      @add-parallel="onMenuAddParallel"
      @remove="onMenuRemove"
      @close="isMenuOpen = false"
    />
  </div>
</template>
