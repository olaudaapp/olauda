<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon, SearchIcon, SubjectIcon } from '@/common/icons';
import { rankByQuery } from '@/common/utils/searchRank';
import { courseSelectionFor } from '@/modules/courses/types';
import {
  categoryLabel,
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePendingChoice } from '@/modules/groups/composables/usePendingChoice';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { AdminSubject } from '@/modules/groups/types';
import { groupSubjectRoute } from '@/modules/groups/utils/routes';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import GroupSettingsSubjectsCreateModal from './GroupSettingsSubjectsCreateModal.vue';

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);
const groupId = useGroupPageId();
const subjectAdmin = useSubjectAdmin();
const { subjects, canEditSubjects, loading, loadFailed, retry } = subjectAdmin;
const { checkPermission, activeGroupDaltonEnabled } = useGroups();
const canEditDalton = computed(() =>
  checkPermission('edit_group_configuration'),
);

const confirmModal = useConfirmModal();
const { savingDaltonEnabled, saveDaltonEnabled } = useGroupGeneralSettings();
const { shown: daltonShown, choose: chooseDalton } = usePendingChoice(
  activeGroupDaltonEnabled,
  changeDaltonEnabled,
);

async function changeDaltonEnabled(enabled: boolean): Promise<boolean> {
  // Disabling removes every Dalton lesson from the schedule.
  const isConfirmed =
    enabled ||
    (await confirmModal.ask({
      title: t('groups.settings.dalton.confirm_turn_off.title'),
      content: t('groups.settings.dalton.confirm_turn_off.description'),
      submitText: t('common.actions.save'),
      danger: true,
    }));
  return isConfirmed && saveDaltonEnabled(enabled);
}

const searchQuery = ref('');
const filteredSubjects = computed(() =>
  rankByQuery(
    subjects.value,
    searchQuery.value,
    ({ name, category, courses }) => [
      { text: subjectLabel(name, t, te), weight: 1 },
      { text: categoryLabel(category, t, te), weight: 0.6 },
      ...courses.map((course) => ({
        text: courseLabel(course.name, t, te),
        weight: 0.7,
      })),
    ],
  ),
);

const summaryOf = ({ category, courses, isDalton }: AdminSubject) =>
  [
    categoryLabel(category, t, te),
    courseSelectionFor(category) !== 'none' &&
      t('courses.count', courses.length),
    activeGroupDaltonEnabled.value && isDalton && t('courses.subject.dalton'),
  ]
    .filter(Boolean)
    .join(', ');

const isCreating = ref(false);
function openCreateModal() {
  isCreating.value = true;
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <div class="list-bleed mb-4">
      <BaseList
        :label="t('groups.settings.dalton.label')"
        :desc="t('groups.settings.dalton.description')"
        :checked="daltonShown"
        toggle
        :separator="false"
        :disabled="!canEditDalton || savingDaltonEnabled"
        @update:checked="chooseDalton"
      />
    </div>

    <BaseLoading v-if="loading && subjects.length === 0" />
    <BaseLoadError v-else-if="loadFailed" @retry="retry">
      {{ t('courses.errors.load_subjects') }}
    </BaseLoadError>
    <BaseEmptyState
      v-else-if="subjects.length === 0"
      :primary-label="t('courses.subject.new')"
      class="flex-1"
      :icon="SubjectIcon"
      :primary-action="canEditSubjects ? openCreateModal : undefined"
    >
      {{ t('courses.subject_list.empty') }}
    </BaseEmptyState>

    <template v-else>
      <div class="flex items-center gap-2 w-full mb-4">
        <BaseSearchInput
          id="group-subject-search"
          v-model="searchQuery"
          class="min-w-0 flex-1"
          :placeholder="t('courses.subject_list.search')"
        />
        <BaseIconButton
          v-if="canEditSubjects"
          :label="t('courses.subject.new')"
          variant="action"
          :icon="PlusIcon"
          :icon-classes="PLUS_ICON_CLASSES.md"
          @click="openCreateModal"
        />
      </div>

      <BaseEmptyState
        v-if="filteredSubjects.length === 0"
        :message="t('common.search.empty.description')"
        class="flex-1"
        :icon="SearchIcon"
      >
        <template #default>{{
          t('common.search.empty.title', {
            query: searchQuery.trim(),
          })
        }}</template>
      </BaseEmptyState>

      <div v-else class="list-bleed">
        <BaseList
          v-for="(subject, index) in filteredSubjects"
          :key="subject.id"
          :label="subjectLabel(subject.name, t, te)"
          :desc="summaryOf(subject)"
          :separator="index !== filteredSubjects.length - 1"
          :to="groupSubjectRoute(groupId, subject.id)"
        />
      </div>
    </template>

    <GroupSettingsSubjectsCreateModal
      :open="isCreating"
      :subject-admin="subjectAdmin"
      @close="isCreating = false"
    />
  </div>
</template>
