<script setup lang="ts">
import { computed, onActivated } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { NotebookText } from '@lucide/vue';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import CoursePersonalizedViewNotice from '@/modules/courses/components/CoursePersonalizedViewNotice.vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteShelfCard from '@/modules/notes/components/NoteShelfCard.vue';
import { useExamToStudyFor } from '@/modules/notes/composables/useExamToStudyFor';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import {
  promoteShelf,
  sortShelvesByRecency,
} from '@/modules/notes/utils/shelves';

const SKELETON_SHELVES = 6;

const { t } = useI18n();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { exam: studyExam, shelfKey: studyShelfKey } = useExamToStudyFor(groupId);
const { canCreate } = useNotePermissions(groupId);
const noteFormModal = useNoteFormModal();

const { shelves, loading, loadError, personalized, hiddenByCourses } = library;

const shelvesByRecency = computed(() =>
  promoteShelf(sortShelvesByRecency(shelves.value), studyShelfKey.value),
);
const ownShelves = computed(() =>
  shelvesByRecency.value.filter(({ isOwn }) => isOwn),
);
const otherShelves = computed(() =>
  shelvesByRecency.value.filter(({ isOwn }) => !isOwn),
);

const personalizedNotice = useDismissibleNotice('personalizedNotes');
const showPersonalizedNotice = computed(
  () =>
    !personalizedNotice.isDismissed.value &&
    personalized.value &&
    hiddenByCourses.value > 0 &&
    !loading.value,
);

const isEmpty = computed(
  () => !loading.value && !loadError.value && shelves.value.length === 0,
);

function openCreateForm() {
  noteFormModal.openNew(groupId, { local: true });
}

// Kept alive while a shelf or note is open, so the page is where it was left
// on return. Taken before leaving: once the next page replaced the library,
// the page is too short to still be scrolled that far.
let scrollTop = 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});
onActivated(() => {
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
});
</script>

<template>
  <div class="flex flex-1 flex-col p-4">
    <div class="page-column">
      <CoursePersonalizedViewNotice
        :show="showPersonalizedNotice"
        :class="{ 'mb-6': showPersonalizedNotice }"
        @dismiss="personalizedNotice.dismiss"
      />

      <div
        v-if="loading"
        class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:grid-cols-3"
        aria-busy="true"
      >
        <BaseSkeleton
          v-for="index in SKELETON_SHELVES"
          :key="index"
          width="full"
          height="72px"
          radius="xl"
        />
      </div>

      <BaseEmptyState
        v-else-if="loadError"
        :message="t('common.errors.check_connection')"
        :primary-label="t('common.actions.retry')"
        class="flex-1"
        :primary-action="() => void library.reload()"
      >
        {{ t('notes.errors.load') }}
      </BaseEmptyState>

      <BaseEmptyState
        v-else-if="isEmpty"
        :message="
          canCreate
            ? t('notes.empty.description')
            : t('notes.empty.description_read_only')
        "
        :primary-label="t('notes.actions.create')"
        class="flex-1"
        :icon="NotebookText"
        :primary-action="canCreate ? openCreateForm : undefined"
      >
        {{ t('notes.empty.title') }}
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-8">
        <BaseSection
          v-if="ownShelves.length"
          :title="t('notes.library.own_courses')"
        >
          <div
            class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:grid-cols-3"
          >
            <NoteShelfCard
              v-for="shelf in ownShelves"
              :key="shelf.key"
              :shelf="shelf"
              :group-id="groupId"
              :study-exam="shelf.key === studyShelfKey ? studyExam : undefined"
            />
          </div>
        </BaseSection>

        <BaseSection
          v-if="otherShelves.length"
          :title="
            ownShelves.length
              ? t('notes.library.other_courses')
              : t('notes.library.all_courses')
          "
        >
          <div
            class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:grid-cols-3"
          >
            <NoteShelfCard
              v-for="shelf in otherShelves"
              :key="shelf.key"
              :shelf="shelf"
              :group-id="groupId"
              :study-exam="shelf.key === studyShelfKey ? studyExam : undefined"
            />
          </div>
        </BaseSection>
      </div>
    </div>
  </div>
</template>
