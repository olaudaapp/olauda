<script setup lang="ts">
import { computed, defineAsyncComponent, onActivated, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import NoteShelfCourseMenu from '@/modules/notes/components/NoteShelfCourseMenu.vue';
import NoteShelfFilters from '@/modules/notes/components/NoteShelfFilters.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfExams } from '@/modules/notes/composables/useShelfExams';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useKeptScroll } from '@/common/composables/useKeptScroll';
import { useStepBack } from '@/common/composables/useStepBack';
import { useSplitView } from '@/common/composables/useViewport';
import type { NearExam } from '@/modules/notes/utils/examNotes';
import {
  noteLibraryRoute,
  noteShelfRoute,
  shelfCourseOfRoute,
  shelfExamOfRoute,
} from '@/modules/notes/utils/routes';
import {
  notesByMonth,
  openShelf,
  shelfPrefill,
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
const { shelfTitle, shelfLevel, shelfCourseName, shelfName } =
  useShelfLabels(groupId);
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
/** The exam whose notes alone show, or undefined for all notes. */
const exam = ref(linkedShelf.value ? undefined : shelfExamOfRoute(route));

const view = computed(() => {
  const shelf = library.findShelf(shelfKey.value);
  return shelf && openShelf(shelf, courseId.value);
});
const showsAllCourses = computed(
  () => !!view.value?.shelf.courses.length && !view.value.course,
);
const { byExam, isPending: examsPending } = useShelfExams(groupId, view);
const examNotes = computed(() => exam.value && byExam.value[exam.value]);
/** The notes wait for the exams only where they depend on one. */
const loading = computed(
  () =>
    (!view.value && library.loading.value) ||
    (!!exam.value && examsPending.value),
);
const notes = computed(() =>
  loading.value ? [] : (examNotes.value ?? view.value?.notes ?? []),
);
const detailKey = computed(() => {
  if (
    !split.value ||
    !notes.value.length ||
    (route.name !== 'group-note-shelf' && !linkedShelf.value)
  )
    return undefined;
  return linkedId.value ?? notes.value[0]?.id;
});

const months = computed(() => notesByMonth(notes.value));

const showsLinkedNote = () =>
  notes.value.some((note) => note.id === linkedId.value);

/** The link follows what is chosen, except while it is that of an opened note. */
function chooseCourse(course: string | null) {
  showShelf(shelfKey.value, course);
  followChoice();
}

function chooseExam(chosen: NearExam | undefined) {
  showShelf(shelfKey.value, courseId.value, chosen);
  followChoice();
}

function followChoice() {
  if (view.value && !(linkedId.value && showsLinkedNote())) {
    void router.replace(noteShelfRoute(groupId, view.value, exam.value));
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

const stepBack = useStepBack(() => noteLibraryRoute(groupId));
const leave = () => (split.value ? goToLibrary() : stepBack());

function openCreateForm() {
  if (!view.value) return;
  noteFormModal.openNew(groupId, {
    local: true,
    prefill: shelfPrefill(view.value),
  });
}

// Returning from a note restores where the list was; another shelf or course
// opens at its top. So the route is followed first.
onActivated(followRoute);
const { forget: forgetScroll } = useKeptScroll();

watch(
  [
    linkedShelf,
    () => route.params.shelfKey,
    () => route.query.course,
    () => route.query.exam,
    linkedId,
  ],
  ([linked, key, , , id], [previous, , , , previousId]) => {
    if (!split.value) return;
    if (linked || key) {
      followRoute();
    } else if (previous && id === previousId) {
      // Deleting the selected note leaves its shelf open.
      void router.replace(
        view.value
          ? noteShelfRoute(groupId, view.value, exam.value)
          : noteLibraryRoute(groupId),
      );
    }
  },
);

function followRoute() {
  const linked = linkedShelf.value;
  if (!linked) {
    showShelf(
      String(route.params.shelfKey),
      shelfCourseOfRoute(route),
      shelfExamOfRoute(route),
    );
    return;
  }
  // A note opened from the list of all courses, or of an exam, leaves that
  // list as it is.
  if (linked.shelf.key !== shelfKey.value || !showsLinkedNote()) {
    showShelf(linked.shelf.key, linked.course?.id);
  }
}

function showShelf(
  key: string,
  course: string | null | undefined,
  nearExam?: NearExam,
) {
  const previous = view.value;
  const isOtherList = key !== shelfKey.value || nearExam !== exam.value;
  shelfKey.value = key;
  courseId.value = course;
  exam.value = nearExam;
  if (isOtherList || view.value?.course?.id !== previous?.course?.id) {
    forgetScroll();
  }
}
</script>

<template>
  <BaseSplitView
    :detail-key="detailKey"
    :pending-detail="split && loading"
    narrow-pane="list"
    expandable
  >
    <NoteDetailPage v-if="linkedId && !linkedShelf" :key="linkedId" />
    <div v-else class="page-body">
      <div class="page-column">
        <BaseDetailHeader @back="leave" />

        <template v-if="view && !loading">
          <header class="mb-4 flex flex-col gap-1 md:px-3">
            <div class="flex flex-wrap items-baseline gap-x-3">
              <h1 class="min-w-0 wrap-anywhere">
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
            <p>
              {{ t('notes.count', notes.length) }}
            </p>
          </header>

          <BaseReveal :show="!!byExam.next" class="mb-4 md:px-3">
            <NoteShelfFilters
              :exam="exam"
              :has-last-exam="!!byExam.last"
              @update:exam="chooseExam"
            />
          </BaseReveal>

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
                  <div v-if="index > 0" class="separator-row"></div>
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
            v-else-if="examNotes"
            :message="t('notes.empty.description_next_exam')"
            :primary-label="t('notes.actions.create')"
            :secondary-label="t('notes.actions.show_all')"
            class="flex-1"
            :primary-action="canCreate ? openCreateForm : undefined"
            :secondary-action="() => chooseExam(undefined)"
          >
            {{ t('notes.empty.title') }}
          </BaseEmptyState>

          <BaseEmptyState
            v-else
            :message="t('notes.empty.description_shelf')"
            :primary-label="t('notes.actions.create')"
            :secondary-label="t('notes.actions.show_all_courses')"
            class="flex-1"
            :primary-action="canCreate ? openCreateForm : undefined"
            :secondary-action="
              view.shelf.notes.length ? () => chooseCourse(null) : undefined
            "
          >
            {{ t('notes.empty.title') }}
          </BaseEmptyState>
        </template>

        <div v-else-if="loading" class="flex flex-col gap-3" aria-busy="true">
          <BaseSkeleton width="[40%]" height="32px" class="mb-2" />
          <BaseSkeleton width="full" height="56px" />
          <BaseSkeleton width="full" height="56px" />
          <BaseSkeleton width="full" height="56px" />
        </div>

        <BaseEmptyState
          v-else-if="library.loadError.value"
          :message="t('common.errors.check_connection')"
          :primary-label="t('common.actions.retry')"
          class="flex-1"
          :primary-action="() => void library.reload()"
        >
          {{ t('notes.errors.load') }}
        </BaseEmptyState>

        <BaseEmptyState
          v-else
          :message="t('notes.shelf.not_found.description')"
          :primary-label="t('notes.actions.show_all')"
          class="flex-1"
          :primary-action="goToLibrary"
        >
          {{ t('notes.shelf.not_found.title') }}
        </BaseEmptyState>
      </div>
    </div>
    <template #detail><NoteDetailPage :embedded-id="detailKey" /></template>
  </BaseSplitView>
</template>
