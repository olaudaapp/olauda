<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StudyExam } from '@/modules/notes/utils/examToStudyFor';
import { openShelf, type NoteShelf } from '@/modules/notes/utils/shelves';
import { noteShelfRoute } from '@/modules/notes/utils/routes';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';

const props = defineProps<{
  shelf: NoteShelf;
  groupId: string;
  /** The upcoming exam this shelf's notes prepare for, highlighting the card. */
  studyExam?: StudyExam;
}>();

const { t } = useI18n();
const { shelfTitle, shelfLevel, shelfCourseName } = useShelfLabels();

/** What the card opens, so it counts the notes the member finds there. */
const view = computed(() => openShelf(props.shelf));

/** Such as "GK Mr. Miller". The member knows which course they take themselves. */
const courseName = computed(() => {
  if (props.shelf.isOwn) return '';
  const { shelf, course } = view.value;
  return [shelfLevel(shelf), course && shelfCourseName(course)]
    .filter(Boolean)
    .join(' ');
});
const noteCount = computed(() => t('notes.count', view.value.notes.length));

/** The exam takes the count's line, on a card wide enough to move it up. */
const besideTitle = computed(() =>
  props.studyExam ? noteCount.value : courseName.value,
);
</script>

<template>
  <RouterLink
    :to="noteShelfRoute(groupId, view)"
    class="relative flex flex-col rounded-xl bg-ghost-hover px-4 py-3 text-on-ghost transition-hover duration-(--duration-hover) ease-(--ease-hover) hover-overlay press:scale-98"
    :class="{ 'col-span-full': studyExam }"
  >
    <span class="flex items-baseline gap-1.5">
      <span class="truncate text-lg/6 font-semibold">
        {{ shelfTitle(shelf) }}
      </span>
      <span
        v-if="besideTitle"
        class="max-w-1/2 shrink-0 truncate text-base text-on-ghost-muted"
      >
        {{ besideTitle }}
      </span>
    </span>
    <span
      v-if="studyExam"
      class="flex gap-1.5 text-base text-on-ghost-muted"
      :title="studyExam.title"
    >
      <span class="shrink-0 font-medium text-on-ghost">
        {{ t(`notes.study_for.${studyExam.type}`) }}
      </span>
      <span class="truncate">{{ studyExam.title }}</span>
    </span>
    <span v-else class="truncate text-base text-on-ghost-muted">
      {{ noteCount }}
    </span>
  </RouterLink>
</template>
