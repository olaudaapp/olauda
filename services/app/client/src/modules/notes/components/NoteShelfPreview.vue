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
const { shelfName } = useShelfLabels();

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
  <section v-if="view && shown.length" class="flex flex-col">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3>
        {{ t('notes.course_notes.title', { course: shelfName(view) }) }}
      </h3>
      <BaseLink
        v-if="view.notes.length > shown.length"
        :to="noteShelfRoute(groupId, view)"
        class="shrink-0"
      >
        {{ t('notes.actions.show_all_count', view.notes.length) }}
      </BaseLink>
    </div>
    <div class="-mx-4 flex flex-col md:-mx-3">
      <template v-for="(note, index) in shown" :key="note.id">
        <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
        <NoteRow :note="note" :group-id="groupId" show-day />
      </template>
    </div>
  </section>
</template>
