<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import { withLessonDays } from '@/modules/groups/utils/draftLessons';
import GroupAbWeeksField from './GroupAbWeeksField.vue';
import GroupSchoolDaysPicker from './GroupSchoolDaysPicker.vue';
import GroupSettingsScheduleTimes from './GroupSettingsScheduleTimes.vue';

/**
 * The times of a schedule being edited, as a page of their own. The draft
 * follows every change right away.
 */
const props = defineProps<{ draft: EditableScheduleDraft }>();

const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const {
  config,
  lessons,
  schoolDays,
  abWeeks,
  lastUsedSlot,
  editConfig,
  editSchoolDays,
  editAbWeeks,
  finishEdit,
} = props.draft;
const times = useScheduleConfigForm(config);

watch(times.draftConfig, editConfig);
onBeforeUnmount(finishEdit);

useHeaderOverlay(() => ({
  title: t('schedule.config.title'),
  back: () => emit('done'),
}));
</script>

<template>
  <div class="mx-auto flex w-full max-w-120 flex-1 flex-col">
    <span class="mb-3 text-sm font-medium text-on-ghost">{{
      t('schedule.school_days.title')
    }}</span>
    <GroupSchoolDaysPicker
      :model-value="schoolDays"
      :kept="withLessonDays([], lessons)"
      :label="t('schedule.school_days.title')"
      class="mb-4"
      @update:model-value="editSchoolDays"
    />
    <GroupAbWeeksField
      :model-value="abWeeks"
      :school-days="schoolDays"
      class="mb-4"
      @update:model-value="editAbWeeks"
    />

    <GroupSettingsScheduleTimes
      :times="times"
      :school-days="schoolDays"
      :min-slots="lastUsedSlot"
      editable
    />

    <BaseStickyActions>
      <BaseButton form variant="action" @click="emit('done')">
        {{ t('common.actions.done') }}
      </BaseButton>
    </BaseStickyActions>
  </div>
</template>
