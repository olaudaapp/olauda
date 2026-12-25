<script setup lang="ts">
import { computed, defineAsyncComponent, onActivated, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import NoteShelfCourseMenu from '@/modules/notes/components/NoteShelfCourseMenu.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useSplitView } from '@/common/composables/useViewport';
import {
  noteLibraryRoute,
  noteShelfRoute,
  shelfCourseOfRoute,
} from '@/modules/notes/utils/routes';
import {
  hasTopic,
  notesByMonth,
  openShelf,
  shelfPrefill,
  topicsOf,
} from '@/modules/notes/utils/shelves';

const NoteDetailPage = defineAsyncComponent(
  () => import('./NoteDetailPage.vue'),
);
const split = useSplitView();
const i18n = useI18n();
const t = i18n.t.bind(i18n);
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { canCreate } = useNotePermissions(groupId);
const { shelfTitle, shelfLevel, shelfCourseName, shelfName } = useShelfLabels();
const noteFormModal = useNoteFormModal();

// Kept alive behind an opened note, the page follows the route only while
// it is shown, so it keeps showing its shelf as it slides away.
const linkedId = computed(() =>
  split.value && route.name === 'group-note'
    ? String(route.params.noteId)
    : undefined,
);
const linkedShelf = computed(() => {
  if (!linkedId.value) return undefined;
  const note = library.notes.value.find((note) => note.id === linkedId.value);
  return note && library.shelfOf(note);
});
const shelfKey = ref(
  linkedShelf.value?.shelf.key ?? String(route.params.shelfKey),
);
/** Null for all of the shelf's courses, undefined for the one it opens with. */
const courseId = ref(
  linkedShelf.value ? linkedShelf.value.course?.id : shelfCourseOfRoute(route),
);
const topicFilter = ref<string | null>(null);

const view = computed(() => {
  const shelf = library.findShelf(shelfKey.value);
  return shelf && openShelf(shelf, courseId.value);
});
const showsAllCourses = computed(
  () => !!view.value?.shelf.courses.length && !view.value.course,
);
const topics = computed(() => topicsOf(view.value?.notes ?? []));

const shownNotes = computed(() => {
  const notes = view.value?.notes ?? [];
  const topic = topicFilter.value;
  return topic ? notes.filter((note) => hasTopic(note, topic)) : notes;
});
const detailKey = computed(() => {
  if (
    !split.value ||
    !shownNotes.value.length ||
    (route.name !== 'group-note-shelf' && !linkedShelf.value)
  )
    return undefined;
  return linkedId.value ?? shownNotes.value[0]?.id;
});

const months = computed(() => notesByMonth(shownNotes.value));

// A topic whose last note was deleted or moved leaves nothing to filter by.
watch(topics, (current) => {
  const topic = topicFilter.value;
  if (topic && !current.some((each) => hasTopic({ topic: each }, topic))) {
    topicFilter.value = null;
  }
});

const showsLinkedNote = () =>
  shownNotes.value.some((note) => note.id === linkedId.value);

function chooseTopic(topic: string | null) {
  topicFilter.value = topic;
  if (linkedId.value && !showsLinkedNote() && view.value) {
    void router.replace(noteShelfRoute(groupId, view.value));
  }
}

/** The link follows the course, except while it is that of an opened note. */
function chooseCourse(course: string | null) {
  showShelf(shelfKey.value, course);
  if (view.value && !(linkedId.value && showsLinkedNote())) {
    void router.replace(noteShelfRoute(groupId, view.value));
  }
}

const monthFormat = computed(
  () =>
    new Intl.DateTimeFormat(i18n.locale.value, {
      month: 'long',
      year: 'numeric',
    }),
);

// Every navigation titles the document after its route first, also the one that
// only changes the course.
watch(
  [view, () => route.fullPath],
  ([shown]) => {
    if (shown && route.name === 'group-note-shelf') {
      document.title = `${shelfName(shown)} | Olauda`;
    }
  },
  { immediate: true },
);

function goToLibrary() {
  void router.push(noteLibraryRoute(groupId));
}

/** Stepping back keeps the history as it was, and the library where it was left. */
function leave() {
  if (split.value) goToLibrary();
  else if (router.options.history.state.back) router.back();
  else goToLibrary();
}

function openCreateForm() {
  if (!view.value) return;
  noteFormModal.openNew(groupId, {
    local: true,
    prefill: {
      ...shelfPrefill(view.value),
      topic: topicFilter.value ?? undefined,
    },
  });
}

// Returning from a note restores where the list was; another shelf or course
// opens at its top, with every topic.
let scrollTop = 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});
watch(
  [
    linkedShelf,
    () => route.params.shelfKey,
    () => route.query.course,
    linkedId,
  ],
  ([linked, key, , id], [previous, , , previousId]) => {
    if (!split.value) return;
    if (linked || key) {
      followRoute();
    } else if (previous && id === previousId) {
      // Deleting the selected note leaves its shelf open.
      void router.replace(
        view.value
          ? noteShelfRoute(groupId, view.value)
          : noteLibraryRoute(groupId),
      );
    }
  },
);

function followRoute() {
  const linked = linkedShelf.value;
  if (!linked) {
    showShelf(String(route.params.shelfKey), shelfCourseOfRoute(route));
    return;
  }
  // A note opened from the list of all courses leaves that list as it is.
  const isListed =
    linked.shelf.key === shelfKey.value &&
    view.value?.notes.some((note) => note.id === linkedId.value);
  if (!isListed) showShelf(linked.shelf.key, linked.course?.id);
  else if (!showsLinkedNote()) topicFilter.value = null;
}

function showShelf(key: string, course: string | null | undefined) {
  const previous = view.value;
  const isOtherShelf = key !== shelfKey.value;
  shelfKey.value = key;
  courseId.value = course;
  if (isOtherShelf || view.value?.course?.id !== previous?.course?.id) {
    topicFilter.value = null;
    scrollTop = 0;
  }
}
onActivated(() => {
  followRoute();
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
});
</script>

<template>
  <BaseSplitView
    :detail-key="detailKey"
    :pending-detail="split && !view && library.loading.value"
    narrow-pane="list"
    expandable
  >
    <NoteDetailPage v-if="linkedId && !linkedShelf" :key="linkedId" />
    <div v-else class="flex flex-1 flex-col px-4 pt-0 pb-4">
      <div class="mx-auto flex w-full max-w-192 flex-1 flex-col">
        <BaseDetailHeader @back="leave" />

        <template v-if="view">
          <header class="mb-4 flex flex-col gap-1 md:px-3">
            <div class="flex flex-wrap items-baseline gap-x-3">
              <h1 class="min-w-0 break-words [overflow-wrap:anywhere]">
                {{ shelfTitle(view.shelf) }} {{ shelfLevel(view.shelf) }}
              </h1>
              <NoteShelfCourseMenu
                v-if="view.shelf.courses.length > 1"
                :view="view"
                @choose="chooseCourse"
              />
              <span v-else-if="view.course" class="text-xl text-on-ghost-muted">
                {{ shelfCourseName(view.course) }}
              </span>
            </div>
            <p class="m-0 text-on-ghost-muted">
              {{ t('notes.count', view.notes.length) }}
            </p>
          </header>

          <!-- Topics gather the notes of one unit, such as what an exam covers. -->
          <div
            v-if="topics.length"
            class="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide md:mx-0 md:flex-wrap md:px-3"
            role="group"
            :aria-label="t('notes.topics.label')"
          >
            <BaseButton
              size="sm"
              class="shrink-0"
              :variant="topicFilter === null ? 'action' : 'ghost'"
              :surface="topicFilter !== null"
              :aria-pressed="topicFilter === null"
              @click="chooseTopic(null)"
            >
              {{ t('notes.topics.all') }}
            </BaseButton>
            <BaseButton
              v-for="topic in topics"
              :key="topic"
              size="sm"
              class="shrink-0"
              :variant="topicFilter === topic ? 'action' : 'ghost'"
              :surface="topicFilter !== topic"
              :aria-pressed="topicFilter === topic"
              @click="chooseTopic(topic)"
            >
              {{ topic }}
            </BaseButton>
          </div>

          <div v-if="months.length" class="flex flex-col">
            <section
              v-for="(month, monthIndex) in months"
              :key="month.key"
              class="flex flex-col"
            >
              <h3 class="pb-2 md:px-3" :class="{ 'pt-6': monthIndex > 0 }">
                {{ monthFormat.format(month.month) }}
              </h3>
              <div class="flex flex-col max-md:-mx-4">
                <template v-for="(note, index) in month.notes" :key="note.id">
                  <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
                  <NoteRow
                    :selected="detailKey === note.id"
                    :note="note"
                    :group-id="groupId"
                    show-day
                    :show-course="showsAllCourses"
                  />
                </template>
              </div>
            </section>
          </div>

          <BaseEmptyState
            v-else
            class="flex-1"
            :primary-action="canCreate ? openCreateForm : undefined"
            :secondary-action="
              view.shelf.notes.length ? () => chooseCourse(null) : undefined
            "
          >
            {{ t('notes.empty.title') }}
            <template #message>{{
              t('notes.empty.description_shelf')
            }}</template>
            <template #primary-action-label>{{
              t('notes.actions.create')
            }}</template>
            <template #secondary-action-label>{{
              t('notes.actions.show_all_courses')
            }}</template>
          </BaseEmptyState>
        </template>

        <div
          v-else-if="library.loading.value"
          class="flex flex-col gap-3"
          aria-busy="true"
        >
          <BaseSkeleton width="[40%]" height="32px" class="mb-2" />
          <BaseSkeleton width="full" height="56px" />
          <BaseSkeleton width="full" height="56px" />
          <BaseSkeleton width="full" height="56px" />
        </div>

        <BaseEmptyState
          v-else-if="library.loadError.value"
          class="flex-1"
          :primary-action="() => void library.reload()"
        >
          {{ t('notes.errors.load') }}
          <template #message>{{
            t('common.errors.check_connection')
          }}</template>
          <template #primary-action-label>{{
            t('common.actions.retry')
          }}</template>
        </BaseEmptyState>

        <BaseEmptyState v-else class="flex-1" :primary-action="goToLibrary">
          {{ t('notes.shelf.not_found.title') }}
          <template #message>{{
            t('notes.shelf.not_found.description')
          }}</template>
          <template #primary-action-label>{{
            t('notes.actions.show_all')
          }}</template>
        </BaseEmptyState>
      </div>
    </div>
    <template #detail><NoteDetailPage :embedded-id="detailKey" /></template>
  </BaseSplitView>
</template>
