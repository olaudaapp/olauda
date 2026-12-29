<script setup lang="ts">
import { useGroups } from '@/modules/groups/composables/useGroups';
import { ref, computed, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { Library, Plus, Pencil, Trash2, Search } from '@lucide/vue';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import {
  CUSTOM_SUBJECT_OPTION,
  useSubjectNamePicker,
} from '@/modules/groups/composables/useSubjectNamePicker';
import CourseTypePicker from '@/modules/courses/components/CourseTypePicker.vue';
import {
  courseLabel,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import {
  categoryBelongsTo,
  courseSelectionFor,
  courseTypeIsSelectable,
  DEFAULT_COURSE_TYPE,
  defaultSubjectCategory,
  normalizeSubjectCategory,
  resolveCourseType,
  subjectCategoriesFor,
  usesCourseTypes,
  ZUSATZKURS_CATEGORY,
  COURSE_NAME_MAX_LENGTH,
  SUBJECT_NAME_MAX_LENGTH,
  type CourseType,
} from '@/modules/courses/types';
import type { AdminCourse } from '@/modules/groups/types';
import { rankByQuery } from '@/common/utils/searchRank';

const i18n = useI18n();
const { t } = i18n;

const route = useRoute();
const router = useRouter();

const {
  subjects,
  loading,
  saving,
  createSubject,
  updateSubject,
  deleteSubject,
  createCourse,
  updateCourse,
  deleteCourse,
} = useSubjectAdmin();

const { checkPermission, activeGroupType, activeGroupDaltonEnabled } =
  useGroups();
const canEditSubjects = computed(() =>
  checkPermission('edit_subjects_courses'),
);
const canEditDalton = computed(() =>
  checkPermission('edit_group_configuration'),
);

const confirmModal = useConfirmModal();
const { savingDaltonEnabled, saveDaltonEnabled } = useGroupGeneralSettings();
const daltonInput = ref(activeGroupDaltonEnabled.value);

watch(activeGroupDaltonEnabled, (enabled) => {
  daltonInput.value = enabled;
});

async function changeDaltonEnabled(enabled: boolean) {
  daltonInput.value = enabled;

  // Disabling removes every Dalton lesson from the schedule.
  if (!enabled) {
    const isConfirmed = await confirmModal.ask({
      title: t('groups.settings.dalton.confirm_turn_off.title'),
      content: t('groups.settings.dalton.confirm_turn_off.description'),
      submitText: t('common.actions.save'),
      danger: true,
    });

    if (!isConfirmed) {
      daltonInput.value = activeGroupDaltonEnabled.value;
      return;
    }
  }

  const ok = await saveDaltonEnabled(enabled);
  if (!ok) daltonInput.value = activeGroupDaltonEnabled.value;
}

const newSubjectNamePicker = useSubjectNamePicker(activeGroupType);
const newSubjectCategory = ref(defaultSubjectCategory(activeGroupType.value));
const newSubjectIsDalton = ref(false);
const showCreateModal = ref(false);
const newSubjectInputRef = ref<{ focus: () => void } | null>(null);

watch(newSubjectNamePicker.selection, async (selection) => {
  if (selection !== CUSTOM_SUBJECT_OPTION) return;
  newSubjectNamePicker.customName.value = '';
  await nextTick();
  newSubjectInputRef.value?.focus();
});

const groupId = computed(() => route.params.groupId as string);
const subTabId = computed(() => route.params.subTab as string | undefined);
const subject = computed(() => {
  if (!subTabId.value) return null;
  return subjects.value.find((s) => s.id === subTabId.value) || null;
});

const subjectNamePicker = useSubjectNamePicker(activeGroupType);
const subjectCategoryInput = ref(defaultSubjectCategory(activeGroupType.value));
const subjectIsDaltonInput = ref(false);

function categoryLabel(category: string): string {
  const key = `courses.categories.${category}`;
  return i18n.te(key) ? t(key) : category.toUpperCase();
}

const categoryOptions = computed(() =>
  subjectCategoriesFor(activeGroupType.value).map((category) => ({
    value: category,
    label: categoryLabel(category),
  })),
);

// A group that switched its type keeps subjects categorised for the old type
// until they are saved again; the form offers the closest current category.
const storedCategory = computed(() => subject.value?.category ?? '');
const categoryNeedsMigration = computed(
  () =>
    !!storedCategory.value &&
    !categoryBelongsTo(storedCategory.value, activeGroupType.value),
);

function subjectHasCourses(category: string | undefined): boolean {
  return courseSelectionFor(category) !== 'none';
}

function coursesCountLabel(count: number): string {
  return t('courses.count', count);
}

const translationExists = (key: string) => i18n.te(key);

const searchQuery = ref('');
const filteredSubjects = computed(() =>
  rankByQuery(subjects.value, searchQuery.value, (sub) => [
    { text: subjectLabel(sub.name, t, translationExists), weight: 1 },
    { text: categoryLabel(sub.category || ''), weight: 0.6 },
    ...(sub.courses ?? []).map((course) => ({
      text: courseLabel(course.name, t, translationExists),
      weight: 0.7,
    })),
  ]),
);

function courseTypeShortLabel(courseType: string): string {
  const key = `courses.type_abbreviations.${courseType}`;
  return i18n.te(key) ? t(key) : courseType.toUpperCase();
}

// A Zusatzkurs subject types its courses itself, and a regular group has no
// course types at all — only then does the form offer the choice.
const showCourseTypeField = computed(() =>
  courseTypeIsSelectable(subjectCategoryInput.value, activeGroupType.value),
);

const coursesAreForcedZk = computed(
  () =>
    usesCourseTypes(activeGroupType.value) &&
    subjectCategoryInput.value === ZUSATZKURS_CATEGORY,
);

/** The type a course of the subject currently being edited would get. */
function effectiveCourseType(requested: unknown): CourseType | null {
  return resolveCourseType(
    subjectCategoryInput.value,
    activeGroupType.value,
    requested,
  );
}

function toCategory(value: string) {
  return normalizeSubjectCategory(value, activeGroupType.value);
}

// Keep both forms on categories the group currently offers, even when the type
// is switched in another tab while this one stays mounted.
watch(activeGroupType, (groupType) => {
  newSubjectCategory.value = normalizeSubjectCategory(
    newSubjectCategory.value,
    groupType,
  );
  subjectCategoryInput.value = normalizeSubjectCategory(
    subject.value?.category ?? subjectCategoryInput.value,
    groupType,
  );
});

// Sync subject name and category inputs when subject loads or changes
watch(
  subject,
  (newSub) => {
    if (newSub) {
      subjectNamePicker.load(newSub.name);
      subjectCategoryInput.value = normalizeSubjectCategory(
        newSub.category,
        activeGroupType.value,
      );
      subjectIsDaltonInput.value = newSub.isDalton === true;
    }
  },
  { immediate: true },
);

function resetSubjectName() {
  if (subject.value) {
    subjectNamePicker.load(subject.value.name);
    subjectCategoryInput.value = normalizeSubjectCategory(
      subject.value.category,
      activeGroupType.value,
    );
    subjectIsDaltonInput.value = subject.value.isDalton === true;
  }
}

const subjectChanged = computed(
  () =>
    !!subject.value &&
    (subjectNamePicker.storedName.value !== subject.value.name ||
      subjectCategoryInput.value !== storedCategory.value ||
      subjectIsDaltonInput.value !== (subject.value.isDalton === true)),
);

async function handleSave() {
  if (!subject.value) return;
  const name = subjectNamePicker.storedName.value;
  if (!name) return;
  await updateSubject(subject.value.id, {
    name,
    category: subjectCategoryInput.value,
    isDalton: subjectIsDaltonInput.value,
  });
}

async function handleDelete() {
  if (!subject.value) return;
  const ok = await deleteSubject(subject.value.id);
  if (ok) {
    void router.push({
      name: 'group-admin',
      params: { groupId: groupId.value, tab: 'subjects' },
    });
  }
}

function openCreateModal() {
  showCreateModal.value = true;
}

function closeCreateModal() {
  showCreateModal.value = false;
  newSubjectNamePicker.reset();
  newSubjectCategory.value = defaultSubjectCategory(activeGroupType.value);
  newSubjectIsDalton.value = false;
}

async function handleCreate() {
  const name = newSubjectNamePicker.storedName.value;
  if (!name) return;
  const created = await createSubject(
    name,
    newSubjectCategory.value,
    activeGroupDaltonEnabled.value && newSubjectIsDalton.value,
  );
  if (created) {
    newSubjectNamePicker.reset();
    newSubjectCategory.value = defaultSubjectCategory(activeGroupType.value);
    newSubjectIsDalton.value = false;
    showCreateModal.value = false;
  }
}

watch(showCreateModal, async (open) => {
  if (open) {
    await nextTick();
    if (newSubjectNamePicker.isCustom.value) {
      newSubjectInputRef.value?.focus();
    }
  }
});

const showCreateCourseModal = ref(false);
const newCourseName = ref('');
const newCourseType = ref<CourseType>(DEFAULT_COURSE_TYPE);
const newCourseInputRef = ref<{ focus: () => void } | null>(null);

const showEditCourseModal = ref(false);
const editingCourse = ref<AdminCourse | null>(null);
const editCourseName = ref('');
const editCourseType = ref<CourseType>(DEFAULT_COURSE_TYPE);
const editCourseInputRef = ref<{
  focus: () => void;
  select: () => void;
} | null>(null);

async function openCreateCourseModal() {
  newCourseName.value = '';
  newCourseType.value = DEFAULT_COURSE_TYPE;
  showCreateCourseModal.value = true;
  await nextTick();
  newCourseInputRef.value?.focus();
}

async function handleCreateCourse() {
  if (!subject.value || !newCourseName.value.trim()) return;
  const ok = await createCourse(
    subject.value.id,
    newCourseName.value,
    effectiveCourseType(newCourseType.value),
  );
  if (ok) {
    showCreateCourseModal.value = false;
    newCourseName.value = '';
    newCourseType.value = DEFAULT_COURSE_TYPE;
  }
}

async function openEditCourseModal(course: AdminCourse) {
  editingCourse.value = course;
  editCourseName.value = course.name;
  editCourseType.value =
    course.courseType && course.courseType !== 'zk'
      ? course.courseType
      : DEFAULT_COURSE_TYPE;
  showEditCourseModal.value = true;
  await nextTick();
  editCourseInputRef.value?.focus();
  editCourseInputRef.value?.select();
}

const editCourseChanged = computed(
  () =>
    editCourseName.value.trim() !== (editingCourse.value?.name || '') ||
    effectiveCourseType(editCourseType.value) !==
      (editingCourse.value?.courseType ?? null),
);

async function handleEditCourse() {
  if (!subject.value || !editingCourse.value || !editCourseName.value.trim())
    return;
  const ok = await updateCourse(
    editingCourse.value.id,
    editCourseName.value,
    effectiveCourseType(editCourseType.value),
  );
  if (ok) {
    showEditCourseModal.value = false;
    editingCourse.value = null;
    editCourseName.value = '';
    editCourseType.value = DEFAULT_COURSE_TYPE;
  }
}

async function handleDeleteCourse(courseId: string) {
  if (!subject.value) return;
  await deleteCourse(courseId);
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <!-- List View -->
    <div v-if="!subTabId" class="flex flex-1 flex-col">
      <div class="list-bleed mb-4">
        <BaseList
          :label="t('groups.settings.dalton.label')"
          :desc="t('groups.settings.dalton.description')"
          :checked="daltonInput"
          toggle
          :separator="false"
          :disabled="!canEditDalton || savingDaltonEnabled"
          @update:checked="changeDaltonEnabled"
        />
      </div>

      <BaseLoading v-if="loading && subjects.length === 0" />
      <BaseEmptyState
        v-else-if="subjects.length === 0"
        :primary-label="t('courses.subject.new')"
        class="flex-1"
        :icon="Library"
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
            :icon="Plus"
            :icon-classes="PLUS_ICON_CLASSES.md"
            @click="openCreateModal"
          />
        </div>

        <BaseEmptyState
          v-if="filteredSubjects.length === 0"
          :message="t('common.search.empty.description')"
          class="flex-1"
          :icon="Search"
        >
          <template #default>{{
            t('common.search.empty.title', {
              query: searchQuery.trim(),
            })
          }}</template>
        </BaseEmptyState>

        <div v-else class="list-bleed">
          <BaseList
            v-for="(sub, index) in filteredSubjects"
            :key="sub.id"
            :label="subjectLabel(sub.name, t, i18n.te)"
            :desc="
              categoryLabel(sub.category || '') +
              (subjectHasCourses(sub.category)
                ? `, ${coursesCountLabel(sub.courses?.length ?? 0)}`
                : '') +
              (activeGroupDaltonEnabled && sub.isDalton
                ? `, ${t('courses.subject.dalton')}`
                : '')
            "
            :separator="index !== filteredSubjects.length - 1"
            :to="{
              name: 'group-admin',
              params: { groupId, tab: 'subjects', subTab: sub.id },
            }"
          />
        </div>
      </template>

      <BaseModal
        :title="t('courses.subject.new')"
        :submit-text="t('common.actions.add')"
        :open="showCreateModal"
        :submit="handleCreate"
        :loading="saving"
        :requirement="!!newSubjectNamePicker.storedName.value"
        header-actions
        @cancel="closeCreateModal"
      >
        <template #content>
          <BaseFormGroup
            id="new-subject-name"
            :label="t('courses.subject.name')"
            required
          >
            <BaseSelect
              id="new-subject-name"
              v-model="newSubjectNamePicker.selection.value"
              :disabled="saving"
              :options="newSubjectNamePicker.options.value"
            />
          </BaseFormGroup>
          <BaseFormGroup
            v-if="newSubjectNamePicker.isCustom.value"
            id="new-subject-custom"
            :label="t('courses.subject.custom_name')"
            required
          >
            <BaseInput
              id="new-subject-custom"
              ref="newSubjectInputRef"
              v-model="newSubjectNamePicker.customName.value"
              :maxlength="SUBJECT_NAME_MAX_LENGTH"
              :placeholder="t('courses.subject_list.new')"
              :disabled="saving"
            />
          </BaseFormGroup>
          <BaseFormGroup
            id="new-subject-category"
            :label="t('courses.subject.category')"
            required
          >
            <BaseSelect
              id="new-subject-category"
              :model-value="newSubjectCategory"
              :disabled="saving"
              :options="categoryOptions"
              @update:model-value="
                (value) => (newSubjectCategory = toCategory(value))
              "
            />
          </BaseFormGroup>
          <BaseFormGroup
            v-if="activeGroupDaltonEnabled"
            id="new-subject-dalton"
          >
            <div class="flex items-center justify-between">
              <label class="text-sm font-medium" for="new-subject-dalton">{{
                t('courses.subject.dalton')
              }}</label>
              <BaseToggle
                id="new-subject-dalton"
                v-model="newSubjectIsDalton"
                :disabled="saving"
              />
            </div>
          </BaseFormGroup>
        </template>
      </BaseModal>
    </div>

    <!-- Detail View -->
    <BaseLoading v-else-if="loading && subjects.length === 0" />
    <BaseEmptyState v-else-if="!subject" class="flex-1">
      {{ t('courses.errors.load_subjects') }}
    </BaseEmptyState>
    <div v-else class="flex flex-col gap-8">
      <div>
        <BasePageHeader>{{ t('courses.subject.appearance') }}</BasePageHeader>
        <BaseFormContent v-if="canEditSubjects" class="max-w-form">
          <BaseFormGroup id="subject-name" :label="t('courses.subject.name')">
            <BaseSelect
              id="subject-name"
              v-model="subjectNamePicker.selection.value"
              :disabled="saving"
              :options="subjectNamePicker.options.value"
            />
          </BaseFormGroup>
          <BaseFormGroup
            v-if="subjectNamePicker.isCustom.value"
            id="subject-custom-name"
            :label="t('courses.subject.custom_name')"
            required
          >
            <BaseInput
              id="subject-custom-name"
              v-model="subjectNamePicker.customName.value"
              :maxlength="SUBJECT_NAME_MAX_LENGTH"
              :disabled="saving"
              @keyup.enter="handleSave"
            />
          </BaseFormGroup>

          <BaseFormGroup
            id="subject-category"
            :label="t('courses.subject.category')"
            :hint="
              categoryNeedsMigration
                ? t('courses.subject.category_mismatch', {
                    category: categoryLabel(storedCategory),
                  })
                : undefined
            "
          >
            <BaseSelect
              id="subject-category"
              :model-value="subjectCategoryInput"
              :disabled="saving"
              :options="categoryOptions"
              @update:model-value="
                (value) => (subjectCategoryInput = toCategory(value))
              "
            />
          </BaseFormGroup>

          <BaseFormGroup v-if="activeGroupDaltonEnabled" id="subject-dalton">
            <div class="flex items-center justify-between">
              <label class="text-sm font-medium" for="subject-dalton">{{
                t('courses.subject.dalton')
              }}</label>
              <BaseToggle
                id="subject-dalton"
                v-model="subjectIsDaltonInput"
                :disabled="saving"
              />
            </div>
          </BaseFormGroup>

          <BaseRow stack-on-mobile justify="end">
            <BaseButton
              form
              variant="ghost"
              :disabled="saving"
              @click="resetSubjectName"
            >
              {{ t('common.actions.cancel') }}
            </BaseButton>
            <BaseButton
              form
              :disabled="
                saving || !subjectNamePicker.storedName.value || !subjectChanged
              "
              variant="action"
              @click="handleSave"
            >
              {{
                saving ? t('common.states.saving') : t('common.actions.save')
              }}
            </BaseButton>
          </BaseRow>
        </BaseFormContent>
        <dl v-else class="flex flex-col gap-4 max-w-form">
          <BaseFact :label="t('courses.subject.name')">{{
            subjectLabel(subject.name, t, translationExists)
          }}</BaseFact>
          <BaseFact :label="t('courses.subject.category')">{{
            categoryLabel(storedCategory)
          }}</BaseFact>
          <BaseFact
            v-if="activeGroupDaltonEnabled"
            :label="t('courses.subject.dalton')"
            >{{ subject.isDalton ? t('common.yes') : t('common.no') }}</BaseFact
          >
        </dl>
      </div>

      <!-- Courses list section for elective/extra subjects -->
      <BaseSection
        v-if="subjectHasCourses(subject.category)"
        :title="t('courses.subject.courses')"
        :description="
          coursesAreForcedZk ? t('courses.course.forced_zk') : undefined
        "
      >
        <template v-if="canEditSubjects" #action>
          <BaseIconButton
            :label="t('courses.course.new')"
            variant="action"
            :icon="Plus"
            :icon-classes="PLUS_ICON_CLASSES.md"
            @click="openCreateCourseModal"
          />
        </template>

        <p v-if="!subject.courses?.length" class="type-prose">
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
              {{ courseLabel(course.name, t, i18n.te) }}
              <span v-if="course.courseType" class="text-on-ghost-muted">{{
                courseTypeShortLabel(course.courseType)
              }}</span>
            </template>
            <!-- Taller than the row's text, but not to be felt in its height. -->
            <div v-if="canEditSubjects" class="-my-2.5 flex gap-1">
              <BaseIconButton
                :label="t('common.actions.edit')"
                :icon="Pencil"
                @click="openEditCourseModal(course)"
              />
              <BaseIconButton
                :label="t('common.actions.delete')"
                :icon="Trash2"
                @click="handleDeleteCourse(course.id)"
              />
            </div>
          </BaseList>
        </div>
      </BaseSection>

      <!-- Create Course Modal -->
      <BaseModal
        :title="t('courses.course.new')"
        :submit-text="t('common.actions.add')"
        :open="showCreateCourseModal"
        :submit="handleCreateCourse"
        :loading="saving"
        :requirement="!!newCourseName.trim()"
        header-actions
        @cancel="showCreateCourseModal = false"
      >
        <template #content>
          <BaseFormGroup
            id="new-course-name"
            :label="t('courses.course.name')"
            required
          >
            <BaseInput
              id="new-course-name"
              ref="newCourseInputRef"
              v-model="newCourseName"
              :maxlength="COURSE_NAME_MAX_LENGTH"
              :placeholder="t('courses.course.name')"
              :disabled="saving"
              @keyup.enter="handleCreateCourse"
            />
          </BaseFormGroup>
          <CourseTypePicker
            v-if="showCourseTypeField"
            v-model="newCourseType"
            :disabled="saving"
          />
        </template>
      </BaseModal>

      <!-- Edit Course Modal -->
      <BaseModal
        :title="t('courses.course.edit')"
        :submit-text="t('common.actions.save')"
        :open="showEditCourseModal"
        :submit="handleEditCourse"
        :loading="saving"
        :requirement="!!editCourseName.trim() && editCourseChanged"
        @cancel="showEditCourseModal = false"
      >
        <template #content>
          <BaseFormGroup
            id="edit-course-name"
            :label="t('courses.course.name')"
            required
          >
            <BaseInput
              id="edit-course-name"
              ref="editCourseInputRef"
              v-model="editCourseName"
              :maxlength="COURSE_NAME_MAX_LENGTH"
              :placeholder="t('courses.course.name')"
              :disabled="saving"
              @keyup.enter="handleEditCourse"
            />
          </BaseFormGroup>
          <CourseTypePicker
            v-if="showCourseTypeField"
            v-model="editCourseType"
            :disabled="saving"
          />
        </template>
      </BaseModal>

      <BaseSection
        v-if="canEditSubjects"
        :title="t('common.danger_zone')"
        :description="t('courses.confirm_delete_subject.description')"
      >
        <BaseButton form variant="danger" @click="handleDelete">
          {{ t('common.actions.delete') }}
        </BaseButton>
      </BaseSection>
    </div>
  </div>
</template>
