<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { noteShelfRoute } from '@/modules/notes/utils/routes';

const props = defineProps<{
  groupId: string;
  subjectId: string | null;
  subjectName: string;
  courseId: string | null;
  /** How many of the latest notes to show before linking to the rest. */
  limit: number;
}>();

const { t } = useI18n();
const library = useNoteLibrary(() => props.groupId);
const { shelfName } = useShelfLabels(() => props.groupId);

const view = computed(() =>
  library.shelfFor({
    subjectId: props.subjectId,
    subjectName: props.subjectName,
    courseId: props.courseId,
  }),
);
const shown = computed(() => view.value?.notes.slice(0, props.limit) ?? []);
</script>

<!-- What the class wrote down for the course, such as what an exam covers. -->
<template>
  <BaseSection
    v-if="view && shown.length"
    :title="t('notes.course_notes.title', { course: shelfName(view) })"
  >
    <template #action>
      <BaseLink
        v-if="view.notes.length > shown.length"
        :to="noteShelfRoute(groupId, view)"
        class="shrink-0"
      >
        {{ t('notes.actions.show_all_count', view.notes.length) }}
      </BaseLink>
    </template>
    <div class="row-bleed">
      <template v-for="(note, index) in shown" :key="note.id">
        <div v-if="index > 0" class="separator-row"></div>
        <NoteRow :note="note" :group-id="groupId" show-day />
      </template>
    </div>
  </BaseSection>
</template>
