<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import GroupSettingsScheduleFrameFields from './GroupSettingsScheduleFrameFields.vue';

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
  <div class="form-column">
    <GroupSettingsScheduleFrameFields
      :school-days="schoolDays"
      :ab-weeks="abWeeks"
      :lessons="lessons"
      :times="times"
      @update:school-days="editSchoolDays"
      @update:ab-weeks="editAbWeeks"
    />

    <BaseStickyActions>
      <BaseButton form variant="action" @click="emit('done')">
        {{ t('common.actions.done') }}
      </BaseButton>
    </BaseStickyActions>
  </div>
</template>
