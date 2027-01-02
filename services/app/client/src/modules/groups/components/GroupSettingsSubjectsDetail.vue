<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { DeleteIcon, EditIcon, PlusIcon } from '@/common/icons';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import {
  categoryBelongsTo,
  courseSelectionFor,
  usesCourseTypes,
  ZUSATZKURS_CATEGORY,
} from '@/modules/courses/types';
import {
  categoryLabel,
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import { useSubjectForm } from '@/modules/groups/composables/useSubjectForm';
import type { AdminCourse } from '@/modules/groups/types';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import GroupSettingsSubjectsCourseModal from './GroupSettingsSubjectsCourseModal.vue';
import GroupSettingsSubjectsFields from './GroupSettingsSubjectsFields.vue';

const props = defineProps<{ subjectId: string }>();

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);
const router = useRouter();
const groupId = useGroupPageId();
const { activeGroupType, activeGroupDaltonEnabled } = useGroups();
const { courseNames, typeHint } = useCourseTypeNames(groupId);
const subjectAdmin = useSubjectAdmin();
const {
  subjects,
  canEditSubjects,
  loading,
  loadFailed,
  retry,
  saving,
  updateSubject,
  deleteSubject,
  deleteCourse,
} = subjectAdmin;

const subject = computed(
  () => subjects.value.find(({ id }) => id === props.subjectId) ?? null,
);

const form = useSubjectForm();
const { storedName } = form.namePicker;

function showSaved() {
  if (subject.value) form.load(subject.value);
}
// The subject also changes with its courses and with other admins' edits.
watch(subject, (current) => current && form.refresh(current), {
  immediate: true,
});

const isChanged = computed(
  () =>
    !!subject.value &&
    (storedName.value !== subject.value.name ||
      form.category.value !== subject.value.category ||
      form.isDalton.value !== subject.value.isDalton),
);

/** Tells of a category of the group's former type, which saving replaces. */
const categoryHint = computed(() =>
  subject.value &&
  !categoryBelongsTo(subject.value.category, activeGroupType.value)
    ? t('courses.subject.category_mismatch', {
        category: categoryLabel(subject.value.category, t, te),
      })
    : undefined,
);

async function save() {
  if (!storedName.value) return;
  const before = subject.value;
  const saved = await updateSubject(props.subjectId, {
    name: storedName.value,
    category: form.category.value,
    isDalton: form.isDalton.value,
  });
  // What was stored can differ from what was typed. An unchanged object means
  // the reload failed, so the typed values are the closer ones.
  if (saved && subject.value !== before) showSaved();
}

async function remove() {
  if (!(await deleteSubject(props.subjectId))) return;
  void router.push({
    name: 'group-admin',
    params: { groupId, tab: 'subjects' },
  });
}

const areCoursesForcedZk = computed(
  () =>
    !!courseNames.value?.hasZusatzkurse &&
    usesCourseTypes(activeGroupType.value) &&
    form.category.value === ZUSATZKURS_CATEGORY,
);

const isCourseModalOpen = ref(false);
const editedCourse = shallowRef<AdminCourse | null>(null);

function openCourseModal(course: AdminCourse | null) {
  editedCourse.value = course;
  isCourseModalOpen.value = true;
}
</script>

<template>
  <BaseLoading v-if="loading && subjects.length === 0" />
  <BaseLoadError v-else-if="loadFailed" @retry="retry">
    {{ t('courses.errors.load_subjects') }}
  </BaseLoadError>
  <BaseEmptyState v-else-if="!subject" class="flex-1">
    {{ t('courses.errors.load_subjects') }}
  </BaseEmptyState>
  <div v-else class="flex flex-col gap-8">
    <div>
      <BasePageHeader>{{ t('courses.subject.appearance') }}</BasePageHeader>
      <BaseFormContent v-if="canEditSubjects" class="max-w-form">
        <GroupSettingsSubjectsFields
          id="subject"
          :form="form"
          :category-hint="categoryHint"
          :disabled="saving"
          @submit="save"
        />

        <BaseRow stack-on-mobile justify="end">
          <BaseButton
            form
            variant="ghost"
            :disabled="saving"
            @click="showSaved"
          >
            {{ t('common.actions.cancel') }}
          </BaseButton>
          <BaseButton
            form
            :disabled="saving || !storedName || !isChanged"
            variant="action"
            @click="save"
          >
            {{ saving ? t('common.states.saving') : t('common.actions.save') }}
          </BaseButton>
        </BaseRow>
      </BaseFormContent>
      <dl v-else class="flex flex-col gap-4 max-w-form">
        <BaseFact :label="t('courses.subject.name')">{{
          subjectLabel(subject.name, t, te)
        }}</BaseFact>
        <BaseFact :label="t('courses.subject.category')">{{
          categoryLabel(subject.category, t, te)
        }}</BaseFact>
        <BaseFact
          v-if="activeGroupDaltonEnabled"
          :label="t('courses.subject.dalton')"
          >{{ subject.isDalton ? t('common.yes') : t('common.no') }}</BaseFact
        >
      </dl>
    </div>

    <BaseSection
      v-if="courseSelectionFor(subject.category) !== 'none'"
      :title="t('courses.subject.courses')"
      :description="
        areCoursesForcedZk ? t('courses.course.forced_zk') : undefined
      "
    >
      <template v-if="canEditSubjects" #action>
        <BaseIconButton
          :label="t('courses.course.new')"
          variant="action"
          :icon="PlusIcon"
          :icon-classes="PLUS_ICON_CLASSES.md"
          @click="openCourseModal(null)"
        />
      </template>

      <p v-if="!subject.courses.length" class="type-prose">
        {{ t('courses.subject.no_courses') }}
      </p>
      <div v-else class="list-bleed">
        <BaseList
          v-for="(course, index) in subject.courses"
          :key="course.id"
          readonly
          :separator="index < subject.courses.length - 1"
        >
          <template #label>
            {{ courseLabel(course.name, t, te) }}
            <span
              v-if="typeHint(course.courseType)"
              class="text-on-ghost-muted"
              >{{ typeHint(course.courseType) }}</span
            >
          </template>
          <!-- Taller than the row's text, but not to be felt in its height. -->
          <div v-if="canEditSubjects" class="-my-2.5 flex gap-1">
            <BaseIconButton
              :label="t('common.actions.edit')"
              :icon="EditIcon"
              @click="openCourseModal(course)"
            />
            <BaseIconButton
              :label="t('common.actions.delete')"
              :icon="DeleteIcon"
              @click="deleteCourse(course.id)"
            />
          </div>
        </BaseList>
      </div>
    </BaseSection>

    <GroupSettingsSubjectsCourseModal
      :open="isCourseModalOpen"
      :subject-admin="subjectAdmin"
      :subject-id="subjectId"
      :category="form.category.value"
      :course="editedCourse"
      @close="isCourseModalOpen = false"
    />

    <BaseSection
      v-if="canEditSubjects"
      :title="t('common.danger_zone')"
      :description="t('courses.confirm_delete_subject.description')"
    >
      <BaseButton form variant="danger" @click="remove">
        {{ t('common.actions.delete') }}
      </BaseButton>
    </BaseSection>
  </div>
</template>
