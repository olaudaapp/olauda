<script setup lang="ts">
import { computed, onActivated } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { NotebookText } from '@lucide/vue';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import CoursePersonalizedViewNotice from '@/modules/courses/components/CoursePersonalizedViewNotice.vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteExamRecommendation from '@/modules/notes/components/NoteExamRecommendation.vue';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import NoteShelfCard from '@/modules/notes/components/NoteShelfCard.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { sortShelvesByRecency } from '@/modules/notes/utils/shelves';

/** Enough to see what classmates just added, without pushing the shelves down. */
const RECENT_COUNT = 3;
const SKELETON_SHELVES = 6;

const { t } = useI18n();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { canCreate } = useNotePermissions(groupId);
const noteFormModal = useNoteFormModal();

const { shelves, notes, loading, loadError, personalized, hiddenByCourses } =
  library;

const shelvesByRecency = computed(() => sortShelvesByRecency(shelves.value));
const ownShelves = computed(() =>
  shelvesByRecency.value.filter(({ isOwn }) => isOwn),
);
const otherShelves = computed(() =>
  shelvesByRecency.value.filter(({ isOwn }) => !isOwn),
);

const recentlyAdded = computed(() =>
  notes.value
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, RECENT_COUNT),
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
    <div class="mx-auto flex w-full max-w-192 flex-1 flex-col">
      <CoursePersonalizedViewNotice
        :show="showPersonalizedNotice"
        :class="{ 'mb-6': showPersonalizedNotice }"
        @dismiss="personalizedNotice.dismiss"
      />

      <div
        v-if="loading"
        class="grid grid-cols-2 gap-3 md:grid-cols-3"
        aria-busy="true"
      >
        <BaseSkeleton
          v-for="index in SKELETON_SHELVES"
          :key="index"
          width="full"
          height="112px"
          class="rounded-2xl!"
        />
      </div>

      <BaseEmptyState
        v-else-if="loadError"
        class="flex-1"
        :primary-action="() => void library.reload()"
      >
        {{ t('notes.errors.load') }}
        <template #message>{{ t('common.errors.check_connection') }}</template>
        <template #primary-action-label>{{
          t('common.actions.retry')
        }}</template>
      </BaseEmptyState>

      <BaseEmptyState
        v-else-if="isEmpty"
        class="flex-1"
        :icon="NotebookText"
        :primary-action="canCreate ? openCreateForm : undefined"
      >
        {{ t('notes.empty.title') }}
        <template #message>{{
          canCreate
            ? t('notes.empty.description')
            : t('notes.empty.description_read_only')
        }}</template>
        <template #primary-action-label>{{
          t('notes.actions.create')
        }}</template>
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-8">
        <NoteExamRecommendation :group-id="groupId" />

        <section v-if="recentlyAdded.length" class="flex flex-col">
          <h3 class="pb-2">{{ t('notes.library.recent') }}</h3>
          <div class="flex flex-col max-md:-mx-4">
            <template v-for="(note, index) in recentlyAdded" :key="note.id">
              <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
              <NoteRow :note="note" :group-id="groupId" show-shelf show-day />
            </template>
          </div>
        </section>

        <section v-if="ownShelves.length" class="flex flex-col">
          <h3 class="pb-3">{{ t('notes.library.own_courses') }}</h3>
          <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
            <NoteShelfCard
              v-for="shelf in ownShelves"
              :key="shelf.key"
              :shelf="shelf"
              :group-id="groupId"
            />
          </div>
        </section>

        <section v-if="otherShelves.length" class="flex flex-col">
          <h3 class="pb-3">
            {{
              ownShelves.length
                ? t('notes.library.other_courses')
                : t('notes.library.all_courses')
            }}
          </h3>
          <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
            <NoteShelfCard
              v-for="shelf in otherShelves"
              :key="shelf.key"
              :shelf="shelf"
              :group-id="groupId"
            />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
