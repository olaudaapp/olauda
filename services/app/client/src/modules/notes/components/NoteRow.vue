<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import {
  courseLabel,
  formatSubjectDisplay,
} from '@/modules/courses/utils/subjectLabels';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import type { NoteSummary } from '@/modules/notes/types';
import { noteRoute } from '@/modules/notes/utils/routes';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';

const props = defineProps<{
  note: NoteSummary;
  selected?: boolean;
  groupId: string;
  /** Names the day, for lists that are not of one lesson. */
  showDay?: boolean;
  showSubject?: boolean;
}>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const userStore = useUserStore();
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
  props.showSubject
    ? formatSubjectDisplay(props.note.subjectName, props.note.courseName, t, te)
    : props.note.courseName && props.note.courseType
      ? courseLabel(props.note.courseName, t, te)
      : null,
);

const day = computed(() => (props.showDay ? formatNoteDay(props.note) : null));
</script>

<template>
  <RouterLink
    :to="noteRoute(groupId, note.id)"
    :aria-current="selected ? 'true' : undefined"
    :class="{ 'bg-ghost-hover': selected }"
    class="grid grid-flow-col grid-cols-[minmax(0,1fr)] auto-cols-auto items-start gap-3 rounded-none md:rounded-xl px-4 md:px-3 py-3 md:pt-2 text-on-ghost outline-none transition-[background-color,scale] duration-(--duration-hover) ease-(--ease-hover) [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover focus-visible:shadow-focus-ring press:scale-99"
  >
    <div class="flex min-w-0 flex-col">
      <h3 class="truncate text-lg/6" :title="note.title">{{ note.title }}</h3>
      <div
        v-if="day || courseTag || note.topic"
        class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-on-ghost-muted"
      >
        <template v-if="day">
          <span>{{ day }}</span>
          <span v-if="courseTag || note.topic" aria-hidden="true">•</span>
        </template>
        <span v-if="courseTag" :class="isOwnCourse ? 'text-accent' : ''">
          {{ courseTag }}
        </span>
        <span v-if="note.topic" class="min-w-0 truncate">{{ note.topic }}</span>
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
