<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from 'vue';
import { whenever } from '@vueuse/core';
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
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useGroupSetup } from '@/modules/groups/composables/useGroupSetup';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import { useScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import { useScheduleDraftSave } from '@/modules/groups/composables/useScheduleDraftSave';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { GroupSetupStep } from '@/modules/groups/utils/groupSetup';
import { importedDraft } from '@/modules/groups/utils/importedSchedule';
import type { ScheduleDraft } from '@/modules/groups/types';
import type { AbWeeks } from '@/modules/schedule/types';
import { sameTimes } from '@/modules/schedule/utils/breaks';
import { withLessonDays } from '@/modules/groups/utils/draftLessons';
import GroupAbWeeksField from '@/modules/groups/components/GroupAbWeeksField.vue';
import GroupScheduleSetupOptions from '@/modules/groups/components/GroupScheduleSetupOptions.vue';
import GroupSchoolDaysPicker from '@/modules/groups/components/GroupSchoolDaysPicker.vue';
import GroupSettingsScheduleDraft from '@/modules/groups/components/GroupSettingsScheduleDraft.vue';
import GroupSettingsScheduleDraftPages from '@/modules/groups/components/GroupSettingsScheduleDraftPages.vue';
import GroupSettingsScheduleTimes from '@/modules/groups/components/GroupSettingsScheduleTimes.vue';
import GroupSetupInvite from '@/modules/groups/components/GroupSetupInvite.vue';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const route = useRoute();
const router = useRouter();
const confirmModal = useConfirmModal();
const groupId = useGroupPageId();
const { checkPermission } = useGroups();
const {
  timetable,
  config: savedConfig,
  schoolDays: savedSchoolDays,
  lessons: savedLessons,
  abWeeks: savedAbWeeks,
  lessonsLoaded,
  lessonsLoadFailed,
  loadLessons,
  saveScheduleBatch,
  saveTimes,
} = useGroupScheduleAdmin();
const subjectAdmin = useSubjectAdmin();
const setup = useGroupSetup(groupId, () => savedLessons.value.length > 0);

const isReady = ref(false);
const steps = shallowRef<readonly GroupSetupStep[]>([]);
/** Where the setup goes on, which the page itself shows. */
const firstStep = ref<GroupSetupStep | null>(null);
// Read once: what the setup itself changes, or the first classmate joining,
// must not take away the step on screen.
whenever(
  () => lessonsLoaded.value && !setup.checkingAlone.value,
  () => {
    steps.value = setup.steps.value;
    firstStep.value = setup.nextStep.value;
    isReady.value = true;
  },
  { immediate: true, once: true },
);

/** The steps after the first one, each a step in the history. */
const {
  subpage: laterStep,
  open: openStep,
  close: closeStep,
  closeAll: closeSteps,
} = useSubpage<GroupSetupStep>('step');

const isSaved = ref(false);
const step = computed(() => laterStep.value ?? firstStep.value);
const stepIndex = computed(() =>
  step.value ? steps.value.indexOf(step.value) : 0,
);
const direction = ref<'forward' | 'backward'>('forward');
watch(
  stepIndex,
  (index, previous) => {
    direction.value = index > previous ? 'forward' : 'backward';
  },
  { flush: 'sync' },
);

/** Lessons, times and days stay a draft until the last step saves them together. */
const draft = useScheduleDraft();
type ScheduleFrame = Omit<ScheduleDraft, 'lessons'>;
const savedFrame = computed<ScheduleFrame>(() => ({
  config: savedConfig.value,
  schoolDays: savedSchoolDays.value,
  abWeeks: savedAbWeeks.value,
}));
draft.load({ lessons: [], ...savedFrame.value });
// The A and B weeks come with the lessons, unlike the times and days.
whenever(isReady, () => draft.load({ lessons: [], ...savedFrame.value }), {
  immediate: true,
  once: true,
});
const times = useScheduleConfigForm(draft.config);
// Times changed among the lessons or read from a photo show in their step too.
watch(draft.config, times.reset);
/** The days as their step shows them, which follow the draft like the times. */
const schoolDays = ref<readonly number[]>(draft.schoolDays.value);
watch(draft.schoolDays, (days) => (schoolDays.value = days));
const abWeeks = ref<AbWeeks | null>(draft.abWeeks.value);
watch(draft.abWeeks, (weeks) => (abWeeks.value = weeks));
/** What the lessons are placed in, as chosen in its step. */
const chosenFrame = computed<ScheduleFrame>(() => ({
  config: times.draftConfig.value,
  schoolDays: schoolDays.value,
  abWeeks: abWeeks.value,
}));
const isChosen = (frame: ScheduleFrame) =>
  sameTimes(chosenFrame.value.config, frame.config) &&
  chosenFrame.value.schoolDays.join() === frame.schoolDays.join() &&
  JSON.stringify(chosenFrame.value.abWeeks) === JSON.stringify(frame.abWeeks);
/** The import being checked, which can have left out subjects it did not know. */
const imported = shallowRef<ImportedScheduleDto | null>(null);
const unmatchedSubjects = computed(() =>
  (imported.value?.unmatchedSubjects ?? [])
    .map((name) => subjectLabel(name, t, te))
    .join(', '),
);

const hasUnsavedDraft = computed(
  () =>
    !isSaved.value &&
    (draft.lessons.value.length > 0 ||
      draft.canUndo.value ||
      !isChosen(savedFrame.value)),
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

/** Whether someone set the schedule up before this setup got anywhere. */
const isDoneByOthers = computed(
  () =>
    !isSaved.value &&
    step.value !== 'invite' &&
    step.value === firstStep.value &&
    !hasUnsavedDraft.value &&
    savedLessons.value.length > 0,
);
// Nothing to do here without the permission or once everything is set up.
watchEffect(() => {
  const isDone =
    isReady.value && (firstStep.value === null || isDoneByOthers.value);
  if (isDone || !checkPermission('edit_schedule')) {
    void router.replace(scheduleRoute);
  }
});

const goBack = () => (step.value === firstStep.value ? leave() : closeStep());

const title = computed(() =>
  steps.value.includes('invite')
    ? t('groups.setup.title')
    : t('schedule.setup.title'),
);
const { isShown: isOnTop } = useHeaderOverlay(() => ({
  title: title.value,
  step: step.value
    ? { current: stepIndex.value + 1, total: steps.value.length }
    : undefined,
  back: goBack,
  isWide: step.value === 'lessons',
}));

const isComplete = ref(false);
/** Short of its end until everything is done, also on the last step. */
const progress = computed(() =>
  isComplete.value ? 1 : (stepIndex.value + 1) / (steps.value.length + 1),
);

function reviewImport(schedule: ImportedScheduleDto) {
  draft.load({
    ...importedDraft(schedule, draft.abWeeks.value),
    schoolDays: draft.schoolDays.value,
  });
  imported.value = schedule;
  void openStep('lessons');
}

/** The chosen times and days are where the lessons start from, not a step to undo. */
function enterLessons() {
  const drafted = {
    config: draft.config.value,
    schoolDays: draft.schoolDays.value,
    abWeeks: draft.abWeeks.value,
  };
  if (!isChosen(savedFrame.value)) saveTimes(chosenFrame.value);
  if (!isChosen(drafted)) {
    draft.load({ lessons: draft.lessons.value, ...chosenFrame.value });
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
  const isSavedNow = await saveDraft({
    timetableId: timetable.value.id,
    startsOn: null,
  });
  if (!isSavedNow) return;
  isSaved.value = true;
  haptic('success');
  // Going back never lands in a step that is already done, so the page itself
  // shows what comes next, or stays as it is while it makes way for the schedule.
  const isInvitingNext = steps.value.includes('invite');
  firstStep.value = isInvitingNext ? 'invite' : 'lessons';
  await closeSteps();
  if (!isInvitingNext) await router.replace(scheduleRoute);
}
</script>

<template>
  <div class="relative flex flex-1 flex-col">
    <!-- Above the steps rather than in each, so it stays in place and grows
         while they slide past. Each leaves room for it at its top; a page
         opened over the lessons does not, and takes the header over as well. -->
    <div
      v-if="step"
      v-show="isOnTop"
      class="absolute inset-x-0 top-0 z-docked mx-auto w-full px-6 pt-4 md:pt-8"
      :class="step === 'lessons' ? 'max-w-350' : 'max-w-132'"
    >
      <BaseProgressBar :value="progress" class="max-w-form" />
    </div>

    <BasePaneTransition :pane-key="step ?? ''" :direction="direction">
      <div
        class="mx-auto flex w-full flex-1 flex-col p-6"
        :class="
          step === 'lessons'
            ? 'max-w-350 pt-4 md:py-8'
            : 'max-w-132 pt-12 md:pt-16 md:pb-8'
        "
      >
        <h1 class="sr-only">{{ title }}</h1>

        <div v-if="lessonsLoadFailed">
          <BaseLoadError @retry="loadLessons">
            {{ t('schedule.errors.load') }}
          </BaseLoadError>
        </div>
        <BaseLoading v-else-if="!step" />

        <template v-else-if="step === 'method'">
          <p class="mb-5">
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
          <h2>{{ t('schedule.config.title') }}</h2>
          <p class="mt-1 mb-6">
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
          <GroupAbWeeksField
            v-model="abWeeks"
            :school-days="schoolDays"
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

        <GroupSetupInvite
          v-else-if="step === 'invite'"
          :group-id="groupId"
          @complete="isComplete = true"
          @done="leave"
        />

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
              <h2 class="mt-8">
                {{
                  imported
                    ? t('schedule.setup.review.title')
                    : t('schedule.setup.lessons.title')
                }}
              </h2>
              <p class="mt-1 mb-6 max-w-160">
                {{
                  imported
                    ? t('schedule.setup.review.description')
                    : t('schedule.setup.lessons.description')
                }}
              </p>
              <p
                v-if="imported && unmatchedSubjects"
                class="-mt-3 mb-6 flex items-center gap-2 text-sm text-on-ghost"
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
                  :disabled="
                    draft.lessons.value.length === 0 ||
                    draft.asksForAbWeek.value
                  "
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
  </div>
</template>
