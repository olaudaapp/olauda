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
</script>

<template>
  <RouterLink
    v-wave
    :to="noteShelfRoute(groupId, shelf.key)"
    class="flex min-h-28 flex-col justify-between gap-4 rounded-2xl border border-ghost-border bg-surface p-4 text-on-ghost outline-none transition-[background-color] duration-(--duration-hover) ease-(--ease-hover) [@media(hover:hover)]:hover:bg-surface-highlight active:bg-surface-highlight focus-visible:shadow-focus-ring"
  >
    <div class="min-w-0">
      <div class="truncate text-lg/6 font-semibold">
        {{ shelfTitle(shelf) }}
      </div>
      <div
        v-if="shelfSubtitle(shelf)"
        class="truncate text-base text-on-ghost-muted"
      >
        {{ shelfSubtitle(shelf) }}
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
