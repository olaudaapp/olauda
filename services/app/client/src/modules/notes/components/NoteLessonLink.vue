<script setup lang="ts">
import { computed } from 'vue';
import { I18nT } from 'vue-i18n';
import { ChevronRight } from '@lucide/vue';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { lessonDay } from '@/modules/notes/utils/noteLessons';
import { useNoteDay } from '@/modules/notes/composables/useNoteDay';

const props = defineProps<{
  groupId: string;
  /** Gone once the lesson left the schedule; its date stays. */
  lessonId: string | null;
  /** YYYY-MM-DD */
  date: string;
}>();

const { formatDay } = useNoteDay();
const day = computed(() => formatDay(lessonDay(props), 'long'));
</script>

<template>
  <component
    :is="lessonId ? 'RouterLink' : 'div'"
    :to="lessonId ? scheduleLessonRoute(groupId, date, lessonId) : undefined"
    class="flex w-fit max-w-full items-center gap-1 text-on-ghost"
    :class="
      lessonId &&
      'relative touch-target after:min-h-11 rounded-sm outline-none hover:underline focus-visible:shadow-focus-ring'
    "
  >
    <i18n-t
      scope="global"
      keypath="notes.lesson.from"
      tag="span"
      class="truncate font-medium text-base/snug"
    >
      <template #day>
        <span class="font-semibold">{{ day }}</span>
      </template>
    </i18n-t>
    <ChevronRight
      v-if="lessonId"
      :size="20"
      class="shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </component>
</template>
