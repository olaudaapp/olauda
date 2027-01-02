<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon } from '@/common/icons';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useScheduleConfigForm } from '@/modules/groups/composables/useScheduleConfigForm';
import { useScheduleTimeFields } from '@/modules/groups/composables/useScheduleTimeFields';
import { groupScheduleSettingsRoute } from '@/modules/groups/utils/routes';
import GroupSettingsScheduleDayPlan from './GroupSettingsScheduleDayPlan.vue';
import GroupSettingsScheduleTimeFields from './GroupSettingsScheduleTimeFields.vue';

/**
 * The shorter times a group can have for single days. Only a switch while it
 * has none, and nothing at all to who cannot turn it on.
 */
const props = defineProps<{
  times: ReturnType<typeof useScheduleConfigForm>;
  editable: boolean;
  /** Whether the reader may say which days are short. */
  canPickDays: boolean;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();
const { saved, form, draftConfig, hasShortDay, shortBreaks, shortBreaksForm } =
  props.times;
const { newBreakSlot, addBreak, setBreakMinutes, removeBreak, moveBreak } =
  shortBreaksForm;

const shown = computed(() =>
  props.editable ? form.value.shortDay : saved.value.shortDay,
);

const { startTime, lessonLength } = useScheduleTimeFields();
const fields = computed(() => {
  const shortDay = shown.value;
  if (!shortDay) return [];
  return [
    startTime(shortDay, (time) => {
      if (form.value.shortDay) form.value.shortDay.startTime = time;
    }),
    lessonLength(shortDay, (minutes) => {
      if (form.value.shortDay) form.value.shortDay.lessonDurationMins = minutes;
    }),
  ];
});
</script>

<template>
  <section
    v-if="editable || shown"
    class="flex max-w-form flex-col gap-3"
    :aria-label="t('schedule.short_days.title')"
  >
    <div>
      <BaseSwitchRow
        v-if="editable"
        v-model="hasShortDay"
        :label="t('schedule.short_days.title')"
      />
      <div v-else class="flex items-center justify-between gap-2">
        <h3>{{ t('schedule.short_days.title') }}</h3>
        <BaseButton
          v-if="canPickDays"
          class="-my-2 shrink-0"
          @click="$router.push(groupScheduleSettingsRoute(groupId, 'days-off'))"
        >
          {{ t('schedule.actions.choose_short_days') }}
        </BaseButton>
      </div>
      <p class="mt-1 type-prose">{{ t('schedule.short_days.description') }}</p>
    </div>

    <template v-if="shown">
      <GroupSettingsScheduleTimeFields
        class="mt-1 mb-4"
        :fields="fields"
        :editable="editable"
      />
      <BaseButton
        v-if="editable"
        class="self-end"
        :icon="PlusIcon"
        :disabled="newBreakSlot === null"
        @click="addBreak"
      >
        {{ t('schedule.actions.add_break') }}
      </BaseButton>
      <GroupSettingsScheduleDayPlan
        :editable="editable"
        :times="shown"
        :total-slots="editable ? draftConfig.totalSlots : saved.totalSlots"
        :breaks="editable ? shortBreaks : shown.breaks"
        @set-minutes="setBreakMinutes"
        @remove="removeBreak"
        @move="moveBreak"
      />
    </template>
  </section>
</template>
