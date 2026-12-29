<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ScheduleConfig, Timetable } from '@/modules/schedule/types';
import { sameTimes } from '@/modules/schedule/utils/breaks';
import { lessonLastSlot } from '@/modules/schedule/utils/lesson';
import { isShortDay } from '@/modules/schedule/utils/timetables';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import { useShownTimetable } from '@/modules/groups/composables/useShownTimetable';
import { useTimetableEdit } from '@/modules/groups/composables/useTimetableEdit';
import GroupSettingsSchedulePeriod from './GroupSettingsSchedulePeriod.vue';
import GroupSettingsScheduleShortDay from './GroupSettingsScheduleShortDay.vue';
import GroupSettingsScheduleStartModal from './GroupSettingsScheduleStartModal.vue';
import GroupSettingsScheduleTimes from './GroupSettingsScheduleTimes.vue';

const { t } = useI18n();
const { checkPermission } = useGroups();
const { shownId, show } = useShownTimetable();
const scheduleAdmin = useGroupScheduleAdmin(shownId);
const {
  schedule,
  today,
  timetable,
  lessons,
  config,
  schoolDays,
  lessonsLoaded,
  savingScheduleConfig: saving,
  saveScheduleBatch,
} = scheduleAdmin;
const timetableEdit = useTimetableEdit(schedule, today);
const { edited, isEditing, asked: changedTimetable } = timetableEdit;

// The server saves the day's layout together with the lessons, so saving it
// before they loaded would empty the schedule.
const canEdit = computed(
  () => checkPermission('edit_schedule') && lessonsLoaded.value,
);

const times = useScheduleConfigForm(config);
const lastUsedSlot = computed(() =>
  Math.max(1, ...lessons.value.map(lessonLastSlot)),
);

function startEditing() {
  if (!canEdit.value) return;
  times.reset();
  timetableEdit.begin(timetable.value);
}

const stopEditing = timetableEdit.end;

/**
 * Whether no day would be different so far: only the times of short days
 * change, and there was none yet.
 */
function changesNoDayYet({ config: before }: Timetable, after: ScheduleConfig) {
  const hadShortDay = schedule.value.shortDays.some(
    ({ startDate }) =>
      startDate <= today.value && isShortDay(schedule.value, startDate),
  );
  return (
    !hadShortDay &&
    sameTimes({ ...before, shortDay: null }, { ...after, shortDay: null })
  );
}

async function submit() {
  if (!edited.value) return;
  const changed = times.draftConfig.value;
  if (sameTimes(edited.value.config, changed)) {
    stopEditing();
    return;
  }
  const start = await timetableEdit.askStart({
    changesDays: !changesNoDayYet(edited.value, changed),
  });
  if (!start || !edited.value) return;
  const savedId = await saveScheduleBatch({
    timetableId: edited.value.id,
    startsOn: start.startsOn,
    lessons: lessons.value,
    config: changed,
  });
  if (!savedId) return;
  if (savedId !== timetable.value.id) show(savedId);
  stopEditing();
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

    <GroupSettingsSchedulePeriod
      :schedule-admin="scheduleAdmin"
      :can-edit="canEdit"
      :disabled="isEditing"
      @show="show"
    />

    <!-- One view for both modes, so its controls come and go with editing. -->
    <GroupSettingsScheduleTimes
      :times="times"
      :editable="isEditing"
      :school-days="schoolDays"
      :min-slots="lastUsedSlot"
    />
    <GroupSettingsScheduleShortDay
      class="mt-8"
      :times="times"
      :editable="isEditing"
      :can-pick-days="checkPermission('manage_schedule_changes')"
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

    <GroupSettingsScheduleStartModal
      :timetable="changedTimetable"
      :schedule="schedule"
      :today="today"
      @answer="timetableEdit.answer"
      @cancel="timetableEdit.cancel"
    />
  </div>
</template>
