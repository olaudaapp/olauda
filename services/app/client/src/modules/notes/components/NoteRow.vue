<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import type { NoteSummary } from '@/modules/notes/types';
import { noteRoute } from '@/modules/notes/utils/routes';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';

const props = defineProps<{
  note: NoteSummary;
  groupId: string;
  /** Names the note's subject and course, for lists that mix shelves. */
  showShelf?: boolean;
  /** Names the day, for lists that are not of one lesson. */
  showDay?: boolean;
}>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const userStore = useUserStore();
const { shelfTitle } = useShelfLabels();
const { formatNoteDay } = useNoteDay();

const isOwnCourse = computed(
  () =>
    !!props.note.courseId &&
    !!userStore.user?.courses.some(
      ({ courseId }) => courseId === props.note.courseId,
    ),
);

/*
 * An Abitur shelf gathers the courses of a level, so each note tells which
 * of them it came from; one from the member's own course stands out.
 */
const courseTag = computed(() =>
  props.note.courseName && (props.note.courseType || props.showShelf)
    ? courseLabel(props.note.courseName, t, te)
    : null,
);

const subject = computed(() =>
  props.showShelf ? shelfTitle(props.note) : null,
);

/* Beside the subject the topic would crowd the line, so it yields. */
const topic = computed(() => (props.showShelf ? null : props.note.topic));

const day = computed(() => (props.showDay ? formatNoteDay(props.note) : null));
</script>

<template>
  <RouterLink
    v-wave
    :to="noteRoute(groupId, note.id)"
    class="grid grid-flow-col grid-cols-[minmax(0,1fr)] auto-cols-auto items-start gap-3 rounded-none md:rounded-xl px-4 md:px-3 py-3 md:pt-2 text-on-ghost outline-none transition-[background-color] duration-(--duration-hover) ease-(--ease-hover) [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover focus-visible:shadow-focus-ring"
  >
    <div class="flex min-w-0 flex-col">
      <h3 class="truncate text-lg/6!" :title="note.title">{{ note.title }}</h3>
      <div
        v-if="day || subject || courseTag || topic"
        class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-ghost-muted"
      >
        <template v-if="day && !subject">
          <span>{{ day }}</span>
          <span v-if="courseTag || topic" aria-hidden="true">•</span>
        </template>
        <span v-if="subject">{{ subject }}</span>
        <span v-if="courseTag" :class="isOwnCourse ? 'text-accent' : ''">
          {{ courseTag }}
        </span>
        <span v-if="topic" class="min-w-0 truncate">{{ topic }}</span>
        <template v-if="day && subject">
          <span aria-hidden="true">•</span>
          <span>{{ day }}</span>
        </template>
      </div>
    </div>

    <!--
      Grid, not flex: only grid sizes the column again once the row's height
      is known, so the square cover can take the height of the text beside it.
      The cover is absolute so the image's own size never widens the column.
    -->
    <div
      v-if="note.cover"
      class="relative aspect-square min-h-8 self-stretch overflow-hidden rounded-md mt-1 bg-ghost-hover"
      aria-hidden="true"
    >
      <TaskFileThumbnail
        :file="note.cover"
        :show-badge="false"
        class="absolute! inset-0"
      />
    </div>
  </RouterLink>
</template>
