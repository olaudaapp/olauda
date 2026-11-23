<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonCourseId,
  lessonSubjectId,
  lessonSubjectName,
} from '@/modules/schedule/utils/lesson';

const props = defineProps<{
  lesson: Lesson;
  /** The day the lesson takes place, as YYYY-MM-DD. */
  date: string;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { canCreate } = useNotePermissions(groupId);
const { shelfTitle, shelfSubtitle } = useShelfLabels();
const noteFormModal = useNoteFormModal();

/** Notes name the lesson as the weekly schedule holds it. */
const scheduledId = computed(() => props.lesson._originalId ?? props.lesson.id);

const lessonNotes = computed(() =>
  library.notes.value.filter(
    (note) =>
      note.lessonId === scheduledId.value && note.lessonDate === props.date,
  ),
);

const subjectId = computed(() => lessonSubjectId(props.lesson));

/** Earlier lessons of the course, for picking up where this one started. */
const shelf = computed(() =>
  subjectId.value
    ? library.shelfFor({
        subjectId: subjectId.value,
        subjectName: lessonSubjectName(props.lesson),
        courseId: lessonCourseId(props.lesson),
      })
    : undefined,
);
const hasEarlierNotes = computed(
  () => (shelf.value?.notes.length ?? 0) > lessonNotes.value.length,
);

function addNote() {
  if (!subjectId.value) return;
  noteFormModal.openNew(groupId, {
    local: true,
    prefill: {
      subjectId: subjectId.value,
      courseId: lessonCourseId(props.lesson) ?? undefined,
      lesson: { lessonId: scheduledId.value, date: props.date },
    },
  });
}
</script>

<!-- What the class wrote down in this lesson. -->
<template>
  <section class="flex flex-col">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3>{{ t('schedule.lesson.notes') }}</h3>
      <BaseButton
        v-if="canCreate && subjectId && !lesson.cancelled"
        variant="ghost"
        :icon="Plus"
        @click="addNote"
      >
        {{ t('schedule.actions.add_note') }}
      </BaseButton>
    </div>

    <div
      v-if="library.loading.value"
      class="flex flex-col gap-2"
      aria-busy="true"
    >
      <BaseSkeleton width="[60%]" height="20px" />
      <BaseSkeleton width="[85%]" height="16px" />
    </div>

    <BaseLoadError v-else-if="library.loadError.value" @retry="library.reload">
      {{ t('notes.errors.load') }}
    </BaseLoadError>

    <template v-else>
      <div v-if="lessonNotes.length" class="flex flex-col max-md:-mx-4">
        <template v-for="(note, index) in lessonNotes" :key="note.id">
          <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
          <NoteRow :note="note" :group-id="groupId" />
        </template>
      </div>

      <p v-else class="py-6 text-center text-on-ghost-muted">
        {{ t('schedule.lesson.no_notes') }}
      </p>

      <BaseLink
        v-if="shelf && hasEarlierNotes"
        :to="noteShelfRoute(groupId, shelf.key)"
        class="self-start"
      >
        {{
          t('notes.actions.show_course_notes', {
            course: [shelfTitle(shelf), shelfSubtitle(shelf)]
              .filter(Boolean)
              .join(' '),
          })
        }}
      </BaseLink>
    </template>
  </section>
</template>
