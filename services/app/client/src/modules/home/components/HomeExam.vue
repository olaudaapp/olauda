<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import {
  addDays,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { useOpenTasks } from '@/modules/home/composables/useOpenTasks';
import { useRelativeDay } from '@/modules/home/composables/useRelativeDay';
import HomeSection from './HomeSection.vue';
import HomeTaskList from './HomeTaskList.vue';

const props = defineProps<{
  examId: string;
  /** YYYY-MM-DD */
  today: string;
  /** Whether to list the class notes to review for it. */
  withNotes: boolean;
}>();

/** The latest lessons are what an exam is most likely about. */
const NOTE_COUNT = 3;

const { t } = useI18n();
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();
const { formatRelativeDay } = useRelativeDay();
const openTasks = useOpenTasks();
const library = useNoteLibrary(groupId);
const { shelfName } = useShelfLabels();

const exam = computed(() =>
  openTasks.value.find(({ id }) => id === props.examId),
);

const heading = computed(() =>
  exam.value?.type
    ? t(`tasks.types.${exam.value.type}`)
    : t('tasks.categories.exam'),
);
const date = computed(
  () =>
    exam.value &&
    schoolDayOf(new Date(exam.value.dueDate), timeZoneOf(groupId)),
);

/** The heading names the day already. */
const isTodayOrTomorrow = computed(
  () =>
    !!date.value &&
    date.value <= isoDate(addDays(parseIsoDate(props.today), 1)),
);

const shelf = computed(
  () =>
    props.withNotes &&
    exam.value &&
    library.shelfFor({
      subjectId: exam.value.subjectId ?? null,
      subjectName: exam.value.subjectName,
      courseId: exam.value.courseId ?? null,
    }),
);
const notes = computed(() =>
  shelf.value ? shelf.value.notes.slice(0, NOTE_COUNT) : [],
);
</script>

<!-- The next exam with the class notes to review for it. -->
<template>
  <HomeSection
    v-if="exam"
    :heading="heading"
    :detail="date && formatRelativeDay(date, today)"
    :to="taskRoute(groupId, exam.id)"
  >
    <HomeTaskList :tasks="[exam]" :hide-due-date="isTodayOrTomorrow" />

    <div v-if="shelf && notes.length > 0" class="mt-4 flex flex-col">
      <h3 class="mb-1 md:px-3">{{ t('home.exam.notes.title') }}</h3>
      <div class="flex flex-col max-md:-mx-4">
        <template v-for="(note, index) in notes" :key="note.id">
          <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
          <NoteRow :note="note" :group-id="groupId" show-day />
        </template>
      </div>
      <BaseLink
        v-if="shelf.notes.length > notes.length"
        :to="noteShelfRoute(groupId, shelf)"
        class="mt-2 self-start"
      >
        {{ t('notes.actions.show_course_notes', { course: shelfName(shelf) }) }}
      </BaseLink>
    </div>
  </HomeSection>
</template>
