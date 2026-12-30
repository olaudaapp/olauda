<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonsSlotRange,
  periodsLabel,
} from '@/modules/schedule/utils/lesson';
import { replacedDetails } from '@/modules/schedule/utils/scheduleChanges';

/** What a change makes of a lesson, in the few words of a list. */
const props = defineProps<{
  /** The lesson as its change turns it out. */
  lesson: Lesson;
  /** The lesson as the weekly schedule holds it. */
  original: Lesson;
}>();

const { t } = useI18n();
const { formatDayName, getDisplayName } = useScheduleDisplay();

/** The subject, day and periods the change took the place of. */
const replaced = computed(() =>
  replacedDetails(props.lesson, props.original, [
    getDisplayName,
    ({ day }) => formatDayName(day),
    (lesson) => periodsLabel(lessonsSlotRange([lesson]), t),
  ]),
);

/** The new room, with the old one where nothing else changed. */
const newRoom = computed(() => {
  const { room } = props.lesson;
  const original = props.original.room;
  if (!room || room === original) return null;
  return original && !replaced.value
    ? t('schedule.room_change', { room, original })
    : `${t('schedule.editor.fields.room.label')} ${room}`;
});
</script>

<template>
  <span v-if="lesson.cancelled" class="font-medium text-danger">
    {{ t('schedule.cancelled') }}
  </span>
  <span v-else-if="newRoom || replaced" class="flex flex-wrap gap-x-3 gap-y-1">
    <span v-if="newRoom">{{ newRoom }}</span>
    <span v-if="replaced">
      {{ t('schedule.changes.instead_of', { original: replaced }) }}
    </span>
  </span>
  <span v-else>{{ t('schedule.changes.as_planned') }}</span>
</template>
