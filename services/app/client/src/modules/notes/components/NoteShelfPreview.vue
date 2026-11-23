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
const { shelfTitle, shelfSubtitle } = useShelfLabels();

const shelf = computed(() =>
  library.shelfFor({
    subjectId: props.subjectId,
    subjectName: props.subjectName,
    courseId: props.courseId,
  }),
);
const shown = computed(() => shelf.value?.notes.slice(0, props.limit) ?? []);
</script>

<!-- What the class wrote down for the course, such as what an exam covers. -->
<template>
  <section v-if="shelf && shown.length" class="flex flex-col">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3>
        {{
          t('notes.course_notes.title', {
            course: [shelfTitle(shelf), shelfSubtitle(shelf)]
              .filter(Boolean)
              .join(' '),
          })
        }}
      </h3>
      <BaseLink
        v-if="shelf.notes.length > shown.length"
        :to="noteShelfRoute(groupId, shelf.key)"
        class="shrink-0"
      >
        {{ t('notes.actions.show_all_count', shelf.notes.length) }}
      </BaseLink>
    </div>
    <div class="flex flex-col max-md:-mx-4">
      <template v-for="(note, index) in shown" :key="note.id">
        <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
        <NoteRow :note="note" :group-id="groupId" show-day />
      </template>
    </div>
  </section>
</template>
