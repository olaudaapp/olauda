<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import { useReturnRoute } from '@/common/composables/useReturnRoute';
import { useSubpage } from '@/common/composables/useSubpage';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import {
  useCourseSelection,
  type Enrollment,
} from '@/modules/courses/composables/useCourseSelection';
import { useCourseSetup } from '@/modules/courses/composables/useCourseSetup';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';
import { useHasCourses } from '@/modules/courses/composables/useHasCourses';
import { usePersonalization } from '@/modules/courses/composables/usePersonalization';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { isAppPath } from '@/modules/auth/utils/returnPath';
import { toastError } from '@/api/toastError';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import CourseLevelPicker from '@/modules/courses/components/CourseLevelPicker.vue';
import CourseSetupSchedule from '@/modules/courses/components/CourseSetupSchedule.vue';
import CourseSetupStatus from '@/modules/courses/components/CourseSetupStatus.vue';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
const { findGroup } = useGroups();
const {
  courseSubjects,
  loading: loadingSubjects,
  loaded: subjectsLoaded,
  loadFailed,
  retry: retrySubjects,
} = useGroupSubjects(groupId);
const userStore = useUserStore();
const { setPersonalization } = usePersonalization();

const {
  selections,
  pickCourse,
  refreshSelections,
  translatedName,
  optionsForSubject,
  hasRequiredSelections,
  selectedCourses,
  saveCourses,
} = useCourseSelection(groupId);

const {
  levelChoiceSubjects,
  levelOptions,
  levels,
  hasAllLevels,
  needsLessonChoice,
  loadingLessons,
  lessonsError,
  retryLessons,
  scheduleConfig,
  setupLessons,
  resolution,
  toggleCourse,
  canToggleCourse,
  enrollments,
  openSubjects,
} = useCourseSetup(groupId);

type Step = 'levels' | 'lessons';

/** The lessons after the levels, a step in the history. */
const {
  subpage: laterStep,
  open: openStep,
  close: closeStep,
  closeAll: closeSteps,
} = useSubpage<Step>('step');
/** What the page itself shows. */
const firstStep = ref<Step>('levels');
const step = computed(() => laterStep.value ?? firstStep.value);
const saving = ref(false);

// Members editing their setup from settings go back there once done, and new
// ones to the page they had opened.
const finishedRoute = computed<RouteLocationRaw>(() => {
  const { returnTo } = route.query;
  if (returnTo === 'settings') {
    return { name: 'group-admin', params: { groupId, tab: 'courses' } };
  }
  return isAppPath(returnTo)
    ? returnTo
    : { name: 'group-home', params: { groupId } };
});
/** Opened from the settings, not because the group asks a new member. */
const isFromSettings = route.query.returnTo === 'settings';
const { leave: returnToSettings } = useReturnRoute(finishedRoute);

const hasCourses = useHasCourses(groupId);
// The group menu offers a member without courses nothing to filter, so
// skipping stays their way to see all of them. Saving leaves the page as it
// is while it makes way for the next one.
const isEditingExisting = computed<boolean>((before) =>
  saving.value
    ? !!before
    : findGroup(groupId)?.courseSetup === 'done' &&
      (hasCourses.value || !subjectsLoaded.value),
);

const isAbitur = computed(() => findGroup(groupId)?.groupType === 'abitur');
const missingRequired = computed(() =>
  isAbitur.value ? !hasAllLevels.value : !hasRequiredSelections.value,
);
const isRefused = ref(false);
/** Gone once the member made the choices it asks for. */
const error = computed(() =>
  isRefused.value && missingRequired.value
    ? t('courses.errors.required_missing')
    : '',
);

// Assumed until the subjects are there, as nearly every group has some.
const hasLevelChoices = computed(
  () => !subjectsLoaded.value || levelChoiceSubjects.value.length > 0,
);
// Without a level to choose, the timetable is all there is to ask.
const isLessonStep = computed(
  () => isAbitur.value && (step.value === 'lessons' || !hasLevelChoices.value),
);
const loading = computed(
  () => loadingSubjects.value || (isLessonStep.value && loadingLessons.value),
);

// The group's admins can change subjects while the member picks.
watch(courseSubjects, () => refreshSelections(userStore.user?.courses ?? []), {
  immediate: true,
});

useHeaderOverlay(() => ({
  title: t('courses.setup.title'),
  step:
    isAbitur.value && hasLevelChoices.value && needsLessonChoice.value
      ? { current: step.value === 'levels' ? 1 : 2, total: 2 }
      : undefined,
  back:
    step.value === 'lessons'
      ? closeStep
      : isFromSettings
        ? returnToSettings
        : undefined,
  isWide: isLessonStep.value,
}));

const description = computed(() => {
  if (!isAbitur.value) return t('courses.setup.description');
  return isLessonStep.value
    ? t('courses.setup.description_lessons')
    : t('courses.setup.description_levels');
});

const submitLabel = computed(() =>
  isAbitur.value && !isLessonStep.value && needsLessonChoice.value
    ? t('common.actions.continue')
    : t('common.actions.done'),
);

const hasOpenLessons = computed(
  () => isLessonStep.value && openSubjects.value.length > 0,
);

const openSubjectNames = computed(() =>
  openSubjects.value.map((subject) => translatedName(subject.name)),
);

/** Takes the setup out of the history, so going back never lands in it again. */
async function leaveSetup() {
  if (route.query.returnTo === 'settings') {
    returnToSettings();
    return;
  }
  const target = finishedRoute.value;
  // Stays on screen while the history goes back past it.
  firstStep.value = step.value;
  await closeSteps();
  await router.replace(target);
}

// Skipping leaves the member without courses, so "only mine" would hide everything.
async function saveAndFinish(courses: Enrollment[], personalized: boolean) {
  if (saving.value) return;
  saving.value = true;
  try {
    await saveCourses(courses);
    if (findGroup(groupId)?.personalized !== personalized) {
      await setPersonalization(groupId, personalized);
    }
    await leaveSetup();
  } catch (e: unknown) {
    console.error('Course setup failed:', e);
    toastError(e, t('courses.errors.save'));
  } finally {
    saving.value = false;
  }
}

function showLessonStep() {
  // Loaded while the member picks levels; a failed load gets a second try.
  if (lessonsError.value) retryLessons();
  void openStep('lessons');
}

async function submit() {
  if (isLessonStep.value) return saveAndFinish(enrollments.value, true);

  isRefused.value = missingRequired.value;
  if (isRefused.value) return;

  if (isAbitur.value) {
    return needsLessonChoice.value
      ? showLessonStep()
      : saveAndFinish(enrollments.value, true);
  }
  return saveAndFinish(selectedCourses.value, true);
}

const skip = () => saveAndFinish([], false);
</script>

<template>
  <BasePaneTransition
    :pane-key="step"
    :direction="step === 'lessons' ? 'forward' : 'backward'"
  >
    <form
      novalidate
      class="mx-auto flex w-full flex-1 flex-col p-6 pt-4 md:py-8"
      :class="isLessonStep ? 'max-w-262' : 'max-w-132'"
      @submit.prevent="submit"
    >
      <p class="mb-6">{{ description }}</p>

      <BaseFormContent class="flex-1" fill :error="error">
        <BaseLoading v-if="loading" />

        <BaseLoadError v-else-if="loadFailed" @retry="retrySubjects">
          {{ t('courses.errors.load_subjects') }}
        </BaseLoadError>

        <BaseLoadError
          v-else-if="isLessonStep && lessonsError"
          @retry="retryLessons"
        >
          {{ t('schedule.errors.load') }}
        </BaseLoadError>

        <div v-else-if="isLessonStep" class="flex flex-col gap-4">
          <CourseSetupStatus :open-subject-names="openSubjectNames" />
          <CourseSetupSchedule
            :lessons="setupLessons"
            :config="scheduleConfig"
            :states="resolution.states"
            :can-toggle="canToggleCourse"
            @toggle="toggleCourse"
          />
        </div>

        <CourseLevelPicker
          v-else-if="isAbitur"
          v-model="levels"
          :subjects="levelChoiceSubjects"
          :options="levelOptions"
        />

        <BaseEmptyState v-else-if="!courseSubjects.length" class="flex-1">
          {{ t('courses.setup.none_offered') }}
        </BaseEmptyState>

        <div v-else class="flex flex-col gap-5">
          <BaseFormGroup
            v-for="subject in courseSubjects"
            :id="subject.id"
            :key="subject.id"
            :label="translatedName(subject.name)"
          >
            <BaseSelect
              :id="subject.id"
              :model-value="selections[subject.id] ?? ''"
              :options="optionsForSubject(subject)"
              @update:model-value="(v) => pickCourse(subject.id, v)"
            />
          </BaseFormGroup>
        </div>
      </BaseFormContent>

      <BaseStickyActions>
        <BaseButton
          v-if="isEditingExisting"
          form
          surface
          :disabled="saving"
          @click="leaveSetup"
        >
          {{ t('common.actions.cancel') }}
        </BaseButton>
        <BaseButton v-else form surface :disabled="saving" @click="skip">
          {{ t('common.actions.skip') }}
        </BaseButton>
        <BaseButton
          type="submit"
          form
          variant="action"
          :loading="saving"
          :disabled="saving || loading || loadFailed || hasOpenLessons"
        >
          {{ submitLabel }}
        </BaseButton>
      </BaseStickyActions>
    </form>
  </BasePaneTransition>
</template>
