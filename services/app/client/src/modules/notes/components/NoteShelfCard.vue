<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { NoteShelf } from '@/modules/notes/utils/shelves';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';

const props = defineProps<{
  shelf: NoteShelf;
  groupId: string;
}>();

const { t } = useI18n();
const { shelfTitle, shelfSubtitle } = useShelfLabels();
const { formatNoteDay } = useNoteDay();

const latest = computed(() => props.shelf.notes[0]);

/* A level is short enough to follow the subject; a course name gets a line. */
const subtitle = computed(() => shelfSubtitle(props.shelf));
const level = computed(() => (props.shelf.courseType ? subtitle.value : null));
const course = computed(() => (props.shelf.courseType ? null : subtitle.value));
</script>

<template>
  <RouterLink
    v-wave
    :to="noteShelfRoute(groupId, shelf.key)"
    class="relative flex flex-col justify-between gap-1 rounded-xl bg-ghost-hover px-4 py-3 text-on-ghost transition-colors duration-(--duration-hover) ease-(--ease-hover) hover-overlay"
  >
    <div class="min-w-0">
      <div class="flex items-baseline gap-1.5 text-lg/6">
        <span class="min-w-0 truncate font-semibold">
          {{ shelfTitle(shelf) }}
        </span>
        <span v-if="level" class="shrink-0 text-on-ghost-muted">
          {{ level }}
        </span>
      </div>
      <div v-if="course" class="truncate text-base text-on-ghost-muted">
        {{ course }}
      </div>
    </div>

    <div
      class="flex items-baseline justify-between gap-2 text-sm text-on-ghost-muted"
    >
      <span class="shrink-0 tabular-nums">
        {{ t('notes.count', shelf.notes.length) }}
      </span>
      <span v-if="latest" class="min-w-0 truncate">
        {{ formatNoteDay(latest, 'short') }}
      </span>
    </div>
  </RouterLink>
</template>
