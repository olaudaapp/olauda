<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { GraduationCap, Pencil, RotateCcw } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useCourseSelection } from '@/modules/courses/composables/useCourseSelection';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';
import { usePersonalizedChoice } from '@/modules/courses/composables/usePersonalizedChoice';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { toastError } from '@/api/toastError';

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const { courseSubjects, loading, loadFailed, retry } =
  useGroupSubjects(groupId);
const userStore = useUserStore();
const confirmModal = useConfirmModal();
const { findGroup } = useGroups();
const {
  selections,
  resetSelections,
  translatedName,
  optionsForSubject,
  selectedCourses,
  saveCourses,
  resetCourses,
} = useCourseSelection(groupId);

const saving = ref(false);
const group = computed(() => findGroup(groupId));

const { options: personalizedOptions, chosen: personalized } =
  usePersonalizedChoice(groupId);

const hasSelectedCourses = computed(
  () => group.value?.courseSetup === 'done' && selectedCourses.value.length > 0,
);

function showSavedCourses() {
  resetSelections(userStore.user?.courses ?? []);
}

// Saved courses can change outside this form, so they replace what is shown.
watch(() => [courseSubjects.value, userStore.user?.courses], showSavedCourses, {
  immediate: true,
});

async function selectCourse(subjectId: string, courseId: string) {
  selections[subjectId] = courseId;
  saving.value = true;
  try {
    await saveCourses(selectedCourses.value);
  } catch (e: unknown) {
    showSavedCourses();
    toastError(e, t('courses.errors.save'));
  } finally {
    saving.value = false;
  }
}

function openSetup() {
  void router.push({
    name: 'group-course-setup',
    params: { groupId },
    query: { returnTo: 'settings' },
  });
}

const resetting = ref(false);

async function confirmResetCourses() {
  const confirmed = await confirmModal.ask({
    title: t('courses.confirm_reset.title'),
    content: t('courses.confirm_reset.description'),
    submitText: t('courses.actions.reset_courses'),
    danger: true,
  });
  if (!confirmed) return;

  resetting.value = true;
  try {
    await resetCourses();
  } catch (e: unknown) {
    toastError(e, t('courses.errors.save'));
  } finally {
    resetting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <BaseLoading v-if="loading" />

    <BaseLoadError v-else-if="loadFailed" @retry="retry">
      {{ t('courses.errors.load_subjects') }}
    </BaseLoadError>

    <BaseEmptyState
      v-else-if="courseSubjects.length === 0"
      class="flex-1"
      :icon="GraduationCap"
    >
      {{ t('courses.setup.none_offered') }}
    </BaseEmptyState>

    <BaseEmptyState
      v-else-if="!hasSelectedCourses"
      :message="t('courses.my_courses.empty.description')"
      :primary-label="t('courses.actions.set_up_courses')"
      class="flex-1"
      :icon="GraduationCap"
      :primary-action="openSetup"
    >
      {{ t('courses.my_courses.empty.title') }}
    </BaseEmptyState>

    <div v-else class="flex w-full flex-col gap-8">
      <div
        class="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between"
      >
        <p class="type-prose">
          {{ t('courses.my_courses.description') }}
        </p>
        <BaseButton
          form
          surface
          :icon="Pencil"
          :disabled="resetting || saving"
          @click="openSetup"
        >
          {{ t('courses.actions.edit_courses') }}
        </BaseButton>
      </div>

      <div class="list-bleed">
        <BaseList
          :label="t('account.settings.personalization.label')"
          :desc="t('account.settings.personalization.description')"
          select
          :separator="false"
          :model-value="personalized"
          :options="personalizedOptions"
          @update:model-value="(chosen) => (personalized = chosen)"
        />
      </div>

      <BaseSection :title="t('courses.subject.courses')">
        <div class="list-bleed">
          <BaseList
            v-for="(subject, index) in courseSubjects"
            :key="subject.id"
            :label="translatedName(subject.name)"
            select
            :separator="index !== courseSubjects.length - 1"
            :model-value="selections[subject.id] ?? ''"
            :options="optionsForSubject(subject)"
            :disabled="saving || resetting"
            @update:model-value="selectCourse(subject.id, $event)"
          />
        </div>
      </BaseSection>

      <div>
        <BaseButton
          form
          surface
          :icon="RotateCcw"
          :loading="resetting"
          :disabled="resetting || saving"
          @click="confirmResetCourses"
        >
          {{ t('courses.actions.reset_courses') }}
        </BaseButton>
      </div>
    </div>
  </div>
</template>
