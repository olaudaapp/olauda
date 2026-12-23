<script setup lang="ts">
import { ref } from 'vue';
import { useSubpage } from '@/common/composables/useSubpage';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { LessonFormTarget } from '@/modules/groups/types';
import GroupSettingsScheduleDraftLesson from './GroupSettingsScheduleDraftLesson.vue';
import GroupSettingsScheduleDraftTimes from './GroupSettingsScheduleDraftTimes.vue';

/**
 * The page a schedule is edited on, in the slot, and the full pages that open
 * over it: the times of the day, and a lesson where no panel has room for it.
 */
const props = defineProps<{
  draft: EditableScheduleDraft;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();

defineSlots<{
  default(props: {
    editTimes: () => void;
    editLesson: (target: LessonFormTarget) => void;
  }): unknown;
}>();

const { subpage, open, close } = useSubpage<'times' | 'lesson'>('view');

const editTimes = () => void open('times');

const lessonTarget = ref<LessonFormTarget>({ day: 1, slot: 1 });
const lessonKey = ref(0);

function editLesson(target: LessonFormTarget) {
  lessonTarget.value = target;
  lessonKey.value++;
  // From one lesson to the next, the page itself stays.
  if (subpage.value !== 'lesson') void open('lesson');
}

function removeLesson(id: string) {
  props.draft.deleteLessons(new Set([id]));
  close();
}
</script>

<template>
  <!-- Pages slide across the whole screen, so they reach through the 24px
       gutters of the page around them. -->
  <BasePaneTransition
    class="-mx-6"
    :pane-key="subpage ?? 'schedule'"
    :direction="subpage ? 'forward' : 'backward'"
  >
    <div class="flex flex-1 flex-col px-6">
      <GroupSettingsScheduleDraftTimes
        v-if="subpage === 'times'"
        :draft="draft"
        @done="close"
      />
      <GroupSettingsScheduleDraftLesson
        v-else-if="subpage === 'lesson'"
        :key="lessonKey"
        :target="lessonTarget"
        :draft="draft"
        :subject-admin="subjectAdmin"
        @done="close"
        @remove="removeLesson"
        @add-parallel="editLesson"
      />
      <slot v-else :edit-times="editTimes" :edit-lesson="editLesson" />
    </div>
  </BasePaneTransition>
</template>
