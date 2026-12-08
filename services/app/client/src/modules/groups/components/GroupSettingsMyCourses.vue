<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { GraduationCap, Pencil, RotateCcw } from '@lucide/vue';
import { useSubjectStore } from '@/modules/courses/stores/useSubjectStore';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useCourseSelection } from '@/modules/courses/composables/useCourseSelection';
import { usePersonalization } from '@/modules/courses/composables/usePersonalization';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useToast } from '@/common/composables/useToast';
import { apiErrorMessage } from '@/api/errors';
import type { UnitOption } from '@/common/components/BaseSelect.vue';

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const toast = useToast();
const subjectStore = useSubjectStore();
const userStore = useUserStore();
const confirmModal = useConfirmModal();
const { findGroup } = useGroups();
const { setPersonalization } = usePersonalization();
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

const personalizationOptions = computed<UnitOption[]>(() => [
  { value: 'yes', label: t('account.settings.personalization.options.mine') },
  { value: 'no', label: t('account.settings.personalization.options.all') },
]);

const personalizationValue = computed(() =>
  (group.value?.personalized ?? true) ? 'yes' : 'no',
);

function updatePersonalization(value: string) {
  const personalized = value === 'yes';
  if (personalized === group.value?.personalized) return;
  void setPersonalization(groupId, personalized);
}

const courseSubjects = computed(() => [
  ...subjectStore.requiredCourseSubjects.map((subject) => ({
    subject,
    optional: false,
  })),
  ...subjectStore.optionalCourseSubjects.map((subject) => ({
    subject,
    optional: true,
  })),
]);

const hasSelectedCourses = computed(
  () => group.value?.courseSetup === 'done' && selectedCourses.value.length > 0,
);

function showSavedCourses() {
  resetSelections(userStore.user?.courses ?? []);
}

// Saved courses can change outside this form, so they replace what is shown.
watch(
  () => [
    subjectStore.requiredCourseSubjects,
    subjectStore.optionalCourseSubjects,
    userStore.user?.courses,
  ],
  showSavedCourses,
  { immediate: true },
);

void subjectStore.loadSubjects(groupId);

async function selectCourse(subjectId: string, courseId: string) {
  selections[subjectId] = courseId;
  saving.value = true;
  try {
    await saveCourses(selectedCourses.value);
  } catch (e: unknown) {
    showSavedCourses();
    toast.error(apiErrorMessage(e, t('courses.errors.save')));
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
    toast.error(apiErrorMessage(e, t('courses.errors.save')));
  } finally {
    resetting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <div v-if="subjectStore.loading" class="flex justify-center">
      <BaseSpinner />
    </div>

    <BaseEmptyState
      v-else-if="courseSubjects.length === 0"
      class="flex-1"
      :icon="GraduationCap"
    >
      {{ t('courses.setup.none_offered') }}
    </BaseEmptyState>

    <BaseEmptyState
      v-else-if="!hasSelectedCourses"
      class="flex-1"
      :icon="GraduationCap"
      :primary-action="openSetup"
    >
      {{ t('courses.my_courses.empty.title') }}
      <template #message>
        {{ t('courses.my_courses.empty.description') }}
      </template>
      <template #primary-action-label>
        {{ t('courses.actions.set_up_courses') }}
      </template>
    </BaseEmptyState>

    <div v-else class="flex w-full max-w-150 flex-col gap-8 mx-auto">
      <div
        class="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between"
      >
        <p class="text-base/relaxed text-on-ghost-muted m-0!">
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

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :separator="false"
          :model-value="personalizationValue"
          :options="personalizationOptions"
          :title="t('account.settings.personalization.label')"
          @update:model-value="updatePersonalization"
        >
          <template #label>
            {{ t('account.settings.personalization.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.personalization.description') }}
          </template>
        </BaseList>
      </div>

      <section class="flex flex-col gap-2">
        <h3>{{ t('courses.subject.courses') }}</h3>

        <div class="flex flex-col max-md:-mx-6">
          <BaseList
            v-for="({ subject, optional }, index) in courseSubjects"
            :key="subject.id"
            select
            :separator="index !== courseSubjects.length - 1"
            :model-value="selections[subject.id] ?? ''"
            :options="optionsForSubject(subject, optional)"
            :title="translatedName(subject.name)"
            :disabled="saving || resetting"
            @update:model-value="selectCourse(subject.id, $event)"
          >
            <template #label>
              {{ translatedName(subject.name) }}
            </template>
          </BaseList>
        </div>
      </section>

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
