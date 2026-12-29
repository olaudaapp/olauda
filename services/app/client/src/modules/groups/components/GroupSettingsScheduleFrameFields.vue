<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import { withLessonDays } from '@/modules/groups/utils/draftLessons';
import type { AbWeeks, Lesson } from '@/modules/schedule/types';
import { lastUsedSlot } from '@/modules/schedule/utils/lesson';
import GroupAbWeeksField from './GroupAbWeeksField.vue';
import GroupSchoolDaysPicker from './GroupSchoolDaysPicker.vue';
import GroupSettingsScheduleTimes from './GroupSettingsScheduleTimes.vue';

/** What the lessons of a draft are placed in: its school days, weeks and times. */
defineProps<{
  /** Their days stay school days, and no day ends before the last of them. */
  lessons: Lesson[];
  times: ReturnType<typeof useScheduleConfigForm>;
}>();

const schoolDays = defineModel<readonly number[]>('schoolDays', {
  required: true,
});
const abWeeks = defineModel<AbWeeks | null>('abWeeks', { required: true });

const { t } = useI18n();
</script>

<template>
  <span class="mb-3 text-sm font-medium text-on-ghost">{{
    t('schedule.school_days.title')
  }}</span>
  <GroupSchoolDaysPicker
    v-model="schoolDays"
    :kept="withLessonDays([], lessons)"
    :label="t('schedule.school_days.title')"
    class="mb-4"
  />
  <GroupAbWeeksField v-model="abWeeks" :school-days="schoolDays" class="mb-4" />

  <GroupSettingsScheduleTimes
    :times="times"
    :school-days="schoolDays"
    :min-slots="lastUsedSlot(lessons)"
    editable
  />
</template>
