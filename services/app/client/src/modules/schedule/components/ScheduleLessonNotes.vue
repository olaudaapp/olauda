<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon } from '@/common/icons';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import {
  lessonWeekKey,
  lessonWeekKeyOfNote,
} from '@/modules/notes/utils/noteLessons';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonCourseId,
  lessonSubjectId,
  lessonSubjectName,
  scheduledLessonId,
} from '@/modules/schedule/utils/lesson';
import { lessonNotePrefill } from '@/modules/schedule/utils/lessonPrefill';

const props = defineProps<{
  lesson: Lesson;
  /** The day the lesson takes place, as YYYY-MM-DD. */
  date: string;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);
const { canCreate } = useNotePermissions(groupId);
const { shelfName } = useShelfLabels(groupId);
const noteFormModal = useNoteFormModal();

/** Notes name the lesson as the weekly schedule holds it. */
const lessonKey = computed(() =>
  lessonWeekKey(scheduledLessonId(props.lesson), props.date),
);

const lessonNotes = computed(() =>
  library.notes.value.filter(
    (note) => lessonWeekKeyOfNote(note) === lessonKey.value,
  ),
);

const subjectId = computed(() => lessonSubjectId(props.lesson));

/** Earlier lessons of the course, for picking up where this one started. */
const courseNotes = computed(() =>
  subjectId.value
    ? library.shelfFor({
        subjectId: subjectId.value,
        subjectName: lessonSubjectName(props.lesson),
        courseId: lessonCourseId(props.lesson),
      })
    : undefined,
);
const hasEarlierNotes = computed(
  () => (courseNotes.value?.notes.length ?? 0) > lessonNotes.value.length,
);

function addNote() {
  const prefill = lessonNotePrefill(props.lesson, props.date);
  if (!prefill) return;
  noteFormModal.openNew(groupId, { local: true, prefill });
}
</script>

<!-- What the class wrote down in this lesson. -->
<template>
  <BaseSection :title="t('schedule.lesson.notes')">
    <template #action>
      <BaseButton
        v-if="canCreate && subjectId && !lesson.cancelled"
        variant="ghost"
        :icon="PlusIcon"
        @click="addNote"
      >
        {{ t('schedule.actions.add_note') }}
      </BaseButton>
    </template>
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
      <div v-if="lessonNotes.length" class="row-bleed">
        <template v-for="(note, index) in lessonNotes" :key="note.id">
          <div v-if="index > 0" class="separator-row"></div>
          <NoteRow :note="note" :group-id="groupId" />
        </template>
      </div>

      <p v-else class="py-6 text-center">
        {{ t('schedule.lesson.no_notes') }}
      </p>

      <BaseLink
        v-if="courseNotes && hasEarlierNotes"
        :to="noteShelfRoute(groupId, courseNotes)"
        class="self-start"
      >
        {{
          t('notes.actions.show_course_notes', {
            course: shelfName(courseNotes),
          })
        }}
      </BaseLink>
    </template>
  </BaseSection>
</template>
