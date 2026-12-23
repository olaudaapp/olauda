<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StudyExam } from '@/modules/notes/utils/examToStudyFor';
import { openShelf, type NoteShelf } from '@/modules/notes/utils/shelves';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';

const props = defineProps<{
  shelf: NoteShelf;
  groupId: string;
  /** The upcoming exam this shelf's notes prepare for, highlighting the card. */
  studyExam?: StudyExam;
}>();

const { t } = useI18n();
const { shelfTitle, shelfLevel, shelfCourseName } = useShelfLabels();
const { formatNoteDay } = useNoteDay();

/** What the card opens, so it counts the notes the member finds there. */
const view = computed(() => openShelf(props.shelf));
const latest = computed(() => view.value.notes[0]);
</script>

<template>
  <RouterLink
    :to="noteShelfRoute(groupId, view)"
    class="relative flex flex-col justify-between rounded-xl bg-ghost-hover px-4 py-3 text-on-ghost transition-hover duration-(--duration-hover) ease-(--ease-hover) hover-overlay press:scale-98"
    :class="studyExam ? 'col-span-full gap-2' : ''"
  >
    <div class="min-w-0">
      <div class="flex items-baseline gap-1.5 text-lg/6">
        <span class="min-w-0 truncate font-semibold">
          {{ shelfTitle(shelf) }}
        </span>
        <span v-if="shelf.level" class="shrink-0 text-on-ghost-muted">
          {{ shelfLevel(shelf) }}
        </span>
      </div>
      <div v-if="view.course" class="truncate text-base text-on-ghost-muted">
        {{ shelfCourseName(view.course) }}
      </div>
      <div
        v-if="studyExam"
        class="mt-1 truncate text-sm text-on-ghost-muted"
        :title="studyExam.title"
      >
        <span class="font-medium text-on-ghost">{{
          t(`notes.study_for.${studyExam.type}`)
        }}</span>
        <span v-if="studyExam.title"> · {{ studyExam.title }}</span>
      </div>
    </div>

    <div
      class="flex items-baseline justify-between gap-2 text-sm text-on-ghost-muted"
    >
      <span class="shrink-0 tabular-nums">
        {{ t('notes.count', view.notes.length) }}
      </span>
      <span v-if="latest" class="min-w-0 truncate">
        {{ formatNoteDay(latest, 'short') }}
      </span>
    </div>
  </RouterLink>
</template>
