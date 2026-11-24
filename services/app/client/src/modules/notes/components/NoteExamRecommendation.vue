<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ChevronRight, GraduationCap } from '@lucide/vue';
import { useExamToStudyFor } from '@/modules/notes/composables/useExamToStudyFor';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { noteShelfRoute } from '@/modules/notes/utils/routes';

const props = defineProps<{ groupId: string }>();

const { t } = useI18n();
const { shelfTitle } = useShelfLabels();
const { exam, shelf } = useExamToStudyFor(() => props.groupId);
</script>

<!-- A shortcut to the notes of the subject of the member's next exam. -->
<template>
  <RouterLink
    v-if="exam && shelf"
    v-wave
    :to="noteShelfRoute(groupId, shelf.key)"
    class="relative flex items-center gap-3 rounded-xl bg-ghost-hover px-4 py-3 text-on-ghost transition-colors duration-(--duration-hover) ease-(--ease-hover) hover-overlay"
  >
    <GraduationCap :size="24" class="shrink-0 text-accent" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="truncate text-lg/6 font-semibold">
        {{ t('notes.study_for_exam.title', { subject: shelfTitle(shelf) }) }}
      </span>
      <span class="truncate text-base text-on-ghost-muted" :title="exam.title">
        {{ exam.title }}
      </span>
    </div>
    <ChevronRight
      :size="20"
      class="shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </RouterLink>
</template>
