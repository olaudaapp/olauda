<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlertCircle } from '@lucide/vue';
import { useRoute, useRouter, type RouteLocationNamedRaw } from 'vue-router';
import type { ImportedScheduleDto } from '@/api/schema';
import { useLeaveGuard } from '@/common/composables/useLeaveGuard';
import { useReturnRoute } from '@/common/composables/useReturnRoute';
import { useSubpage } from '@/common/composables/useSubpage';
import { haptic } from '@/common/utils/haptics';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import { useScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import { useScheduleDraftSave } from '@/modules/groups/composables/useScheduleDraftSave';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import { importedDraft } from '@/modules/groups/utils/importedSchedule';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { sameTimes } from '@/modules/schedule/utils/breaks';
import { withLessonDays } from '@/modules/groups/utils/draftLessons';
import GroupScheduleSetupOptions from '@/modules/groups/components/GroupScheduleSetupOptions.vue';
import GroupSchoolDaysPicker from '@/modules/groups/components/GroupSchoolDaysPicker.vue';
import GroupSettingsScheduleDraft from '@/modules/groups/components/GroupSettingsScheduleDraft.vue';
import GroupSettingsScheduleDraftPages from '@/modules/groups/components/GroupSettingsScheduleDraftPages.vue';
import GroupSettingsScheduleTimes from '@/modules/groups/components/GroupSettingsScheduleTimes.vue';

type SetupStep = 'method' | 'times' | 'lessons';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const confirmModal = useConfirmModal();
const groupId = useGroupPageId();
const { checkPermission, usesAiProcessing } = useGroups();
const { days: groupDays, scheduleConfig } = useScheduleDisplay();
const {
  lessons: savedLessons,
  lessonsLoaded,
  lessonsLoadFailed,
  loadLessons,
  saveScheduleBatch,
} = useGroupScheduleAdmin();
const subjectAdmin = useSubjectAdmin();

// Without AI there is no photo to import, so nothing to choose between.
const steps: readonly SetupStep[] = usesAiProcessing(groupId)
  ? ['method', 'times', 'lessons']
  : ['times', 'lessons'];
const firstStep = steps[0]!;

/** The steps after the first one, each a step in the history. */
const {
  subpage: laterStep,
  open: openStep,
  close: closeStep,
  closeAll: closeSteps,
} = useSubpage<SetupStep>('step');

const isSaved = ref(false);
// The last step stays on screen while the saved setup makes way for the schedule.
const step = computed<SetupStep>(() =>
  isSaved.value ? 'lessons' : (laterStep.value ?? firstStep),
);
const stepIndex = computed(() => steps.indexOf(step.value));
const direction = ref<'forward' | 'backward'>('forward');
watch(
  stepIndex,
  (index, previous) => {
    direction.value = index > previous ? 'forward' : 'backward';
  },
  { flush: 'sync' },
);

const progress = computed(() => {
  const current = stepIndex.value + 1;
  const total = steps.length;
  return {
    current,
    total,
    label: t('common.step_of_total', { current, total }),
  };
});

/** Lessons, times and days stay a draft until the last step saves them together. */
const draft = useScheduleDraft();
draft.load({
  lessons: [],
  config: scheduleConfig.value,
  schoolDays: groupDays.value,
});
const times = useScheduleConfigForm(draft.config);
// Times changed among the lessons or read from a photo show in their step too.
watch(draft.config, times.reset);
/** The days as their step shows them, which follow the draft like the times. */
const schoolDays = ref<readonly number[]>(draft.schoolDays.value);
watch(draft.schoolDays, (days) => (schoolDays.value = days));
const sameDays = (a: readonly number[], b: readonly number[]) =>
  a.join() === b.join();
/** The import being checked, which can have left out subjects it did not know. */
const imported = shallowRef<ImportedScheduleDto | null>(null);
const unmatchedSubjects = computed(
  () => imported.value?.unmatchedSubjects.join(', ') ?? '',
);

const hasUnsavedDraft = computed(
  () =>
    !isSaved.value &&
    (draft.lessons.value.length > 0 ||
      draft.canUndo.value ||
      !sameDays(schoolDays.value, groupDays.value) ||
      !sameTimes(times.draftConfig.value, scheduleConfig.value)),
);

useLeaveGuard(hasUnsavedDraft, () =>
  confirmModal.ask({
    title: t('common.confirm_discard.title'),
    content: t('common.confirm_discard.description'),
    submitText: t('common.actions.discard'),
    danger: true,
  }),
);

const scheduleRoute: RouteLocationNamedRaw = {
  name: 'group-schedule',
  params: { groupId },
};
const { leave: returnToOrigin } = useReturnRoute(scheduleRoute);

/** Right after the group was created, which has nothing to go back to yet. */
const isNewGroup = 'created' in route.query;

function leave() {
  if (!isNewGroup) {
    returnToOrigin();
    return;
  }
  void router.replace({ name: 'group-home', params: { groupId } });
}

// Nothing to do here without the permission, or once someone set the schedule
// up before this setup got anywhere.
watchEffect(() => {
  const isUntouched = step.value === firstStep && !hasUnsavedDraft.value;
  if (
    !checkPermission('edit_schedule') ||
    (isUntouched && savedLessons.value.length > 0)
  ) {
    void router.replace(scheduleRoute);
  }
});

const goBack = () => (step.value === firstStep ? leave() : closeStep());

useHeaderOverlay(() => ({
  title: t('schedule.setup.title'),
  back: goBack,
  isWide: step.value === 'lessons',
}));

function reviewImport(schedule: ImportedScheduleDto) {
  draft.load({
    ...importedDraft(schedule),
    schoolDays: draft.schoolDays.value,
  });
  imported.value = schedule;
  void openStep('lessons');
}

/** The chosen times and days are where the lessons start from, not a step to undo. */
function enterLessons() {
  const config = times.draftConfig.value;
  if (
    !sameTimes(config, draft.config.value) ||
    !sameDays(schoolDays.value, draft.schoolDays.value)
  ) {
    draft.load({
      lessons: draft.lessons.value,
      config,
      schoolDays: schoolDays.value,
    });
  }
  void openStep('lessons');
}

/** The timetable reads as a week, so a phone starts it whatever today is. */
const shownDay = ref(draft.schoolDays.value[0]);
const { saving, save: saveDraft } = useScheduleDraftSave(
  draft,
  subjectAdmin,
  saveScheduleBatch,
);

const confirmReplace = () =>
  confirmModal.ask({
    title: t('schedule.setup.confirm_replace.title'),
    content: t('schedule.setup.confirm_replace.description'),
    submitText: t('common.actions.save'),
    danger: true,
  });

async function save() {
  if (savedLessons.value.length > 0 && !(await confirmReplace())) return;
  if (!(await saveDraft())) return;
  isSaved.value = true;
  haptic('success');
  // Going back from the schedule never lands in a setup that is already done.
  await closeSteps();
  await router.replace(scheduleRoute);
}
</script>

<template>
  <BasePaneTransition :pane-key="step" :direction="direction">
    <div
      class="mx-auto flex w-full flex-1 flex-col p-6 pt-4 md:py-8"
      :class="step === 'lessons' ? 'max-w-350' : 'max-w-132'"
    >
      <div v-if="lessonsLoadFailed">
        <BaseLoadError @retry="loadLessons">
          {{ t('schedule.errors.load') }}
        </BaseLoadError>
      </div>
      <div v-else-if="!lessonsLoaded" class="flex justify-center p-8">
        <BaseSpinner />
      </div>

      <template v-else-if="step === 'method'">
        <BaseStepProgress class="mb-6" v-bind="progress" />
        <p class="m-0 mb-5 text-on-ghost-muted">
          {{
            isNewGroup
              ? t('schedule.setup.description_new_group')
              : t('schedule.setup.description')
          }}
        </p>
        <GroupScheduleSetupOptions
          :group-id="groupId"
          @imported="reviewImport"
          @manual="openStep('times')"
        />
        <BaseButton
          v-if="isNewGroup"
          class="mt-5 max-md:w-full md:ml-auto"
          surface
          @click="leave"
        >
          {{ t('common.actions.skip') }}
        </BaseButton>
      </template>

      <template v-else-if="step === 'times'">
        <BaseStepProgress class="mb-6" v-bind="progress" />
        <h2>{{ t('schedule.config.title') }}</h2>
        <p class="m-0 mt-1 mb-6 text-on-ghost-muted">
          {{ t('schedule.setup.times') }}
        </p>
        <span class="mb-3 text-sm font-medium text-on-ghost">{{
          t('schedule.school_days.title')
        }}</span>
        <GroupSchoolDaysPicker
          v-model="schoolDays"
          :kept="withLessonDays([], draft.lessons.value)"
          :label="t('schedule.school_days.title')"
          class="mb-4"
        />
        <GroupSettingsScheduleTimes
          :times="times"
          :school-days="schoolDays"
          :min-slots="draft.lastUsedSlot.value"
          editable
        />
        <BaseStickyActions>
          <BaseButton form surface @click="goBack">
            {{ t('common.actions.back') }}
          </BaseButton>
          <BaseButton form variant="action" @click="enterLessons">
            {{ t('common.actions.continue') }}
          </BaseButton>
        </BaseStickyActions>
      </template>

      <GroupSettingsScheduleDraftPages
        v-else
        v-slot="{ editTimes, editLesson }"
        :draft="draft"
        :subject-admin="subjectAdmin"
      >
        <GroupSettingsScheduleDraft
          v-model:day="shownDay"
          :draft="draft"
          :subject-admin="subjectAdmin"
          @edit-times="editTimes"
          @edit-lesson="editLesson"
        >
          <template #header>
            <BaseStepProgress class="mb-6 w-full max-w-120" v-bind="progress" />
            <h2>
              {{
                imported
                  ? t('schedule.setup.review.title')
                  : t('schedule.setup.lessons.title')
              }}
            </h2>
            <p class="m-0 mt-1 mb-6 max-w-160 text-on-ghost-muted">
              {{
                imported
                  ? t('schedule.setup.review.description')
                  : t('schedule.setup.lessons.description')
              }}
            </p>
            <p
              v-if="imported && unmatchedSubjects"
              class="m-0 -mt-3 mb-6 flex items-center gap-2 text-sm text-on-ghost"
            >
              <AlertCircle
                :size="16"
                class="shrink-0 text-danger"
                aria-hidden="true"
              />
              {{
                t(
                  'schedule.import.loaded_with_unmatched',
                  {
                    count: imported.lessons.length,
                    subjects: unmatchedSubjects,
                  },
                  imported.lessons.length,
                )
              }}
            </p>
          </template>

          <template #footer>
            <BaseStickyActions>
              <BaseButton form surface @click="goBack">
                {{ t('common.actions.back') }}
              </BaseButton>
              <BaseButton
                form
                variant="action"
                :loading="saving"
                :disabled="draft.lessons.value.length === 0"
                @click="save"
              >
                {{ t('common.actions.save') }}
              </BaseButton>
            </BaseStickyActions>
          </template>
        </GroupSettingsScheduleDraft>
      </GroupSettingsScheduleDraftPages>
    </div>
  </BasePaneTransition>
</template>
