<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { parseIsoDate } from '@/common/utils/isoDate';
import { ownSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useExamNotes } from '@/modules/notes/composables/useExamNotes';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import { subjectPrefill } from '@/modules/notes/utils/shelves';
import type { Task } from '@/modules/tasks/types';

const props = defineProps<{ groupId: string; exam: Task }>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const { shelf, since, notes, isOver, isPending } = useExamNotes(
  () => props.groupId,
  () => props.exam,
);
const { canCreate } = useNotePermissions(() => props.groupId);
const { shelfName } = useShelfLabels(() => props.groupId);
const { formatDay } = useNoteDay();
const noteFormModal = useNoteFormModal();

const course = computed(() =>
  shelf.value ? shelfName(shelf.value) : ownSubjectDisplay(props.exam, t, te),
);
/** Once the exam is over, a new note is for the next one. */
const canAdd = computed(() => canCreate.value && !isOver.value);

function addNote() {
  noteFormModal.openNew(props.groupId, {
    local: true,
    prefill: subjectPrefill(props.exam),
  });
}
</script>

<!-- What the class wrote down for an exam: everything since the one before. -->
<template>
  <BaseSection
    v-if="!isPending && (notes.length || canAdd)"
    :title="t('notes.course_notes.title', { course })"
    :description="
      since &&
      t('notes.course_notes.since', { day: formatDay(parseIsoDate(since)) })
    "
  >
    <template v-if="canAdd" #action>
      <BaseButton size="sm" surface @click="addNote">
        {{ t('schedule.actions.add_note') }}
      </BaseButton>
    </template>

    <div v-if="notes.length" class="row-bleed">
      <template v-for="(note, index) in notes" :key="note.id">
        <div v-if="index > 0" class="separator-row"></div>
        <NoteRow :note="note" :group-id="groupId" show-day />
      </template>
    </div>
    <p v-else class="py-6 text-center">
      {{ t('notes.course_notes.empty') }}
    </p>

    <BaseLink
      v-if="shelf && shelf.notes.length > notes.length"
      :to="noteShelfRoute(groupId, shelf)"
      class="self-start"
    >
      {{ t('notes.actions.show_course_notes', { course }) }}
    </BaseLink>
  </BaseSection>
</template>
