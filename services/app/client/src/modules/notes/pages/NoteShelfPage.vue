<script setup lang="ts">
import { computed, onActivated, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { ChevronLeft } from '@lucide/vue';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { noteLibraryRoute } from '@/modules/notes/utils/routes';
import {
  coursesOnShelf,
  hasTopic,
  notesByMonth,
  topicsOf,
} from '@/modules/notes/utils/shelves';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { canCreate } = useNotePermissions(groupId);
const { shelfTitle, shelfSubtitle } = useShelfLabels();
const noteFormModal = useNoteFormModal();

// Kept alive behind an opened note, the page follows the route only while
// it is shown, so it keeps showing its shelf as it slides away.
const shelfKey = ref(String(route.params.shelfKey));
const topicFilter = ref<string | null>(null);

const shelf = computed(() => library.findShelf(shelfKey.value));
const topics = computed(() => topicsOf(shelf.value?.notes ?? []));

const shownNotes = computed(() => {
  const notes = shelf.value?.notes ?? [];
  const topic = topicFilter.value;
  return topic ? notes.filter((note) => hasTopic(note, topic)) : notes;
});
const months = computed(() => notesByMonth(shownNotes.value));

/** An Abitur shelf gathers the courses of a level, which it names. */
const shelfCourses = computed(() =>
  shelf.value?.courseType
    ? coursesOnShelf(shelf.value).map(({ name }) => courseLabel(name, t, te))
    : [],
);

// A topic whose last note was deleted or moved leaves nothing to filter by.
watch(topics, (current) => {
  const topic = topicFilter.value;
  if (topic && !current.some((each) => hasTopic({ topic: each }, topic))) {
    topicFilter.value = null;
  }
});

function chooseTopic(topic: string | null) {
  topicFilter.value = topic;
}

const monthFormat = computed(
  () =>
    new Intl.DateTimeFormat(i18n.locale.value, {
      month: 'long',
      year: 'numeric',
    }),
);

watch(
  [shelf, () => route.name],
  ([shown]) => {
    if (shown && route.name === 'group-note-shelf') {
      const subtitle = shelfSubtitle(shown);
      document.title = `${[shelfTitle(shown), subtitle].filter(Boolean).join(' ')} | Olauda`;
    }
  },
  { immediate: true },
);

function goToLibrary() {
  void router.push(noteLibraryRoute(groupId));
}

/** Stepping back keeps the history as it was, and the library where it was left. */
function leave() {
  if (router.options.history.state.back) router.back();
  else goToLibrary();
}

function openCreateForm() {
  if (!shelf.value) return;
  noteFormModal.openNew(groupId, {
    local: true,
    prefill: {
      ...library.prefillFor(shelf.value),
      topic: topicFilter.value ?? undefined,
    },
  });
}

// Returning from a note restores where the list was; another shelf opens at
// its top, with every topic.
let scrollTop = 0;
onBeforeRouteLeave(() => {
  scrollTop = window.scrollY;
});
onActivated(() => {
  const key = String(route.params.shelfKey);
  if (key !== shelfKey.value) {
    shelfKey.value = key;
    topicFilter.value = null;
    scrollTop = 0;
  }
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
});
</script>

<template>
  <div class="flex flex-1 flex-col p-4">
    <div class="mx-auto flex w-full max-w-192 flex-1 flex-col">
      <div class="mb-6 flex items-center gap-2">
        <BaseTooltip :content="t('common.actions.back')" placement="bottom">
          <BaseButton
            variant="ghost"
            :aria-label="t('common.actions.back')"
            :icon="ChevronLeft"
            @click="leave"
          />
        </BaseTooltip>
      </div>

      <template v-if="shelf">
        <header class="mb-4 flex flex-col gap-1 px-1">
          <div class="flex flex-wrap items-baseline gap-x-3">
            <h1 class="min-w-0 break-words [overflow-wrap:anywhere]">
              {{ shelfTitle(shelf) }}
            </h1>
            <span
              v-if="shelfSubtitle(shelf)"
              class="text-xl text-on-ghost-muted"
            >
              {{ shelfSubtitle(shelf) }}
            </span>
          </div>
          <p class="m-0! text-on-ghost-muted">
            {{ t('notes.count', shelf.notes.length) }}
            <template v-if="shelfCourses.length > 1">
              · {{ shelfCourses.join(', ') }}
            </template>
          </p>
        </header>

        <!-- Topics gather the notes of one unit, such as what an exam covers. -->
        <div
          v-if="topics.length"
          class="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide md:mx-0 md:flex-wrap md:px-1"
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
            <h3 class="px-1 pb-2" :class="{ 'pt-6': monthIndex > 0 }">
              {{ monthFormat.format(month.month) }}
            </h3>
            <div class="flex flex-col max-md:-mx-4">
              <template v-for="(note, index) in month.notes" :key="note.id">
                <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
                <NoteRow :note="note" :group-id="groupId" show-day />
              </template>
            </div>
          </section>
        </div>

        <BaseEmptyState
          v-else
          class="flex-1"
          :primary-action="canCreate ? openCreateForm : undefined"
        >
          {{ t('notes.empty.title') }}
          <template #message>{{ t('notes.empty.description_shelf') }}</template>
          <template #primary-action-label>{{
            t('notes.actions.create')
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
        <template #message>{{ t('common.errors.check_connection') }}</template>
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
</template>
