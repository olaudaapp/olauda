<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Paperclip } from '@lucide/vue';
import { BULLET_MARKER } from '@/common/utils/bullets';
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

const meta = computed(() =>
  [
    props.showShelf ? shelfTitle(props.note) : null,
    props.note.topic,
    props.showDay ? formatNoteDay(props.note) : null,
  ]
    .filter(Boolean)
    .join(' • '),
);

const excerpt = computed(() =>
  props.note.excerpt.replace(BULLET_MARKER, '•').replace(/\s+/g, ' ').trim(),
);
</script>

<template>
  <RouterLink
    v-wave
    :to="noteRoute(groupId, note.id)"
    class="flex items-start gap-3 rounded-none md:rounded-xl px-4 md:px-3 py-3 md:pt-2 text-on-ghost outline-none transition-[background-color] duration-(--duration-hover) ease-(--ease-hover) [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover focus-visible:shadow-focus-ring"
  >
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <h3 class="truncate text-lg/6!" :title="note.title">{{ note.title }}</h3>
      <p
        v-if="excerpt"
        class="m-0! line-clamp-2 break-words [overflow-wrap:anywhere] text-on-ghost-muted"
      >
        {{ excerpt }}
      </p>
      <div
        v-if="courseTag || meta || note.attachmentCount"
        class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-ghost-muted"
      >
        <span
          v-if="courseTag"
          class="rounded-md px-1.5 py-px text-xs font-semibold"
          :class="
            isOwnCourse
              ? 'bg-accent/15 text-accent'
              : 'bg-ghost-hover text-on-ghost-muted'
          "
        >
          {{ courseTag }}
        </span>
        <span v-if="meta" class="min-w-0 truncate">{{ meta }}</span>
        <span
          v-if="note.attachmentCount"
          class="flex items-center gap-0.5 tabular-nums"
          :aria-label="t('notes.files.count', note.attachmentCount)"
        >
          <Paperclip :size="14" aria-hidden="true" />
          {{ note.attachmentCount }}
        </span>
      </div>
    </div>

    <div
      v-if="note.cover"
      class="relative size-16 shrink-0 overflow-hidden rounded-md mt-1 bg-ghost-hover"
      aria-hidden="true"
    >
      <TaskFileThumbnail :file="note.cover" :show-badge="false" />
    </div>
  </RouterLink>
</template>
