<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { lessonLastSlot } from '@/modules/schedule/utils/lesson';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import GroupSettingsScheduleTimes from './GroupSettingsScheduleTimes.vue';

const isEditing = ref(false);

const { t } = useI18n();
const { scheduleConfig } = useScheduleDisplay();
const { checkPermission } = useGroups();
const {
  lessons,
  lessonsLoaded,
  savingScheduleConfig: saving,
  saveScheduleBatch,
} = useGroupScheduleAdmin();

// The server saves the day's layout together with the lessons, so saving it
// before they loaded would empty the schedule.
const canEdit = computed(
  () => checkPermission('edit_schedule') && lessonsLoaded.value,
);

const times = useScheduleConfigForm(scheduleConfig);
const lastUsedSlot = computed(() =>
  Math.max(1, ...lessons.value.map(lessonLastSlot)),
);

function startEditing() {
  if (!canEdit.value) return;
  times.reset();
  isEditing.value = true;
}

function stopEditing() {
  isEditing.value = false;
}

async function submit() {
  const isSaved = await saveScheduleBatch({
    lessons: lessons.value,
    config: times.draftConfig.value,
  });
  if (isSaved) stopEditing();
}
</script>

<template>
  <div>
    <BasePageHeader>
      {{ t('schedule.config.title') }}

      <template #info>
        <BaseInfoButton
          :title="t('schedule.config.title')"
          :description="t('schedule.config.description')"
        />
      </template>

      <template #action>
        <BaseButton
          v-if="canEdit && !isEditing"
          variant="ghost"
          @click="startEditing"
          >{{ t('common.actions.edit') }}</BaseButton
        >
      </template>
    </BasePageHeader>

    <!-- One view for both modes, so its controls come and go with editing. -->
    <GroupSettingsScheduleTimes
      :times="times"
      :editable="isEditing"
      :min-slots="lastUsedSlot"
    />

    <BaseRow
      v-if="isEditing"
      stack-on-mobile
      justify="end"
      class="w-full max-w-form gap-2 mt-6"
    >
      <BaseButton form variant="ghost" @click="stopEditing">
        {{ t('common.actions.cancel') }}
      </BaseButton>
      <BaseButton form variant="action" :disabled="saving" @click="submit">
        {{ saving ? t('common.states.saving') : t('common.actions.save') }}
      </BaseButton>
    </BaseRow>
  </div>
</template>
