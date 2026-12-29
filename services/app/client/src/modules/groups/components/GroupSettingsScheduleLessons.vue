<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ImageUp } from '@lucide/vue';
import { useLeaveGuard } from '@/common/composables/useLeaveGuard';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useShownTimetable } from '@/modules/groups/composables/useShownTimetable';
import { useTimetableEdit } from '@/modules/groups/composables/useTimetableEdit';
import { useScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import { useScheduleDraftImport } from '@/modules/groups/composables/useScheduleDraftImport';
import { useScheduleDraftSave } from '@/modules/groups/composables/useScheduleDraftSave';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import GroupSettingsScheduleDraft from './GroupSettingsScheduleDraft.vue';
import GroupSettingsScheduleDraftPages from './GroupSettingsScheduleDraftPages.vue';
import GroupSettingsSchedulePeriod from './GroupSettingsSchedulePeriod.vue';
import GroupSettingsScheduleStartModal from './GroupSettingsScheduleStartModal.vue';

const { t } = useI18n();
const groupId = useGroupPageId();
const { checkPermission, usesAiProcessing } = useGroups();
const { shownId, show } = useShownTimetable();
const scheduleAdmin = useGroupScheduleAdmin(shownId);
const {
  schedule,
  today,
  timetable,
  lessons,
  config,
  schoolDays,
  abWeeks,
  loadingLessons,
  lessonsLoaded,
  saveScheduleBatch,
} = scheduleAdmin;
const timetableEdit = useTimetableEdit(schedule, today);
const { edited, isEditing, asked: changedTimetable } = timetableEdit;
const subjectAdmin = useSubjectAdmin();

// Saving replaces every lesson, so doing it before they loaded would empty the
// schedule.
const canEdit = computed(
  () => checkPermission('edit_schedule') && lessonsLoaded.value,
);
// Google Gemini reads the image, so only groups that use it can import one.
const canImportImage = computed(
  () => canEdit.value && usesAiProcessing(groupId),
);
const { importing, importDraft } = useScheduleDraftImport(
  groupId,
  () => timetable.value.id,
);

const shownDay = ref<number>();

/** What is on screen: the saved schedule, until editing changes it. */
const draft = useScheduleDraft();
const showSaved = () =>
  draft.load({
    lessons: lessons.value,
    config: config.value,
    schoolDays: schoolDays.value,
    abWeeks: abWeeks.value,
  });
watch(
  [lessons, config, schoolDays, abWeeks],
  () => {
    if (!isEditing.value) showSaved();
  },
  { immediate: true },
);

const { saving, save: saveDraft } = useScheduleDraftSave(
  draft,
  subjectAdmin,
  saveScheduleBatch,
);

/** Every change to the draft is a step in its history, and undone ones are no loss. */
const hasUnsavedDraft = computed(() => isEditing.value && draft.canUndo.value);

const confirmModal = useConfirmModal();
const confirmDiscardDraft = () =>
  confirmModal.ask({
    title: t('common.confirm_discard.title'),
    content: t('common.confirm_discard.description'),
    submitText: t('common.actions.discard'),
    danger: true,
  });

useLeaveGuard(hasUnsavedDraft, confirmDiscardDraft);

function startEditing() {
  timetableEdit.begin(timetable.value);
}

function stopEditing() {
  timetableEdit.end();
  showSaved();
}

async function cancelEditing() {
  if (hasUnsavedDraft.value && !(await confirmDiscardDraft())) return;
  stopEditing();
}

async function save() {
  const start = await timetableEdit.askStart();
  if (!start || !edited.value) return;
  const savedId = await saveDraft({
    timetableId: edited.value.id,
    startsOn: start.startsOn,
  });
  if (!savedId) return;
  if (savedId !== timetable.value.id) show(savedId);
  stopEditing();
}

async function editImportedImage() {
  const imported = await importDraft(draft);
  if (!imported) return;
  startEditing();
  draft.replace(imported);
}
</script>

<template>
  <GroupSettingsScheduleDraftPages
    v-slot="{ editTimes, editLesson }"
    :draft="draft"
    :subject-admin="subjectAdmin"
  >
    <GroupSettingsScheduleDraft
      v-model:day="shownDay"
      :draft="draft"
      :subject-admin="subjectAdmin"
      :editing="isEditing"
      :loading="loadingLessons"
      :timetable-id="timetable.id"
      @edit-times="editTimes"
      @edit-lesson="editLesson"
    >
      <template #header>
        <BasePageHeader>
          <span class="swap-stack">
            <Transition :name="isEditing ? 'swap-wheel-down' : 'swap-wheel-up'">
              <span v-if="isEditing" class="swap-text">
                {{ t('schedule.editor.title') }}
              </span>
              <span v-else class="swap-text">
                {{ t('schedule.editor.lessons') }}
              </span>
            </Transition>
          </span>

          <template #action>
            <Transition name="fade">
              <div v-if="!isEditing" class="flex items-center gap-2">
                <BaseButton
                  v-if="canImportImage"
                  :icon="ImageUp"
                  :disabled="importing"
                  @click="editImportedImage"
                >
                  {{ t('schedule.actions.import_image') }}
                </BaseButton>
                <BaseButton
                  v-if="canEdit"
                  :disabled="importing"
                  @click="startEditing"
                >
                  {{ t('common.actions.edit') }}
                </BaseButton>
              </div>
            </Transition>
          </template>
        </BasePageHeader>
        <GroupSettingsSchedulePeriod
          :schedule-admin="scheduleAdmin"
          :can-edit="canEdit"
          :disabled="isEditing"
          @show="show"
        />
      </template>

      <template #footer>
        <Transition name="fade">
          <BaseStickyActions v-if="isEditing">
            <BaseButton form surface :disabled="saving" @click="cancelEditing">
              {{ t('common.actions.cancel') }}
            </BaseButton>
            <BaseButton
              form
              variant="action"
              :loading="saving"
              :disabled="!hasUnsavedDraft || draft.asksForAbWeek.value"
              @click="save"
            >
              {{ t('schedule.actions.save_changes') }}
            </BaseButton>
          </BaseStickyActions>
        </Transition>
        <GroupSettingsScheduleStartModal
          :timetable="changedTimetable"
          :schedule="schedule"
          :today="today"
          @answer="timetableEdit.answer"
          @cancel="timetableEdit.cancel"
        />
      </template>
    </GroupSettingsScheduleDraft>
  </GroupSettingsScheduleDraftPages>
</template>
