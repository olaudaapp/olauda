<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SaveDayOffDto } from '@/api/schema';
import type { DayOff } from '@/modules/schedule/types';
import { isoDate } from '@/modules/schedule/utils/weekday';

/** Mirrors the server's limit in `common::names`. */
const NAME_MAX_LENGTH = 60;

const props = defineProps<{
  open: boolean;
  /** The day off being edited; a new one without it. */
  dayOff: DayOff | null;
  saving: boolean;
}>();

const emit = defineEmits<{
  save: [dayOff: SaveDayOffDto];
  delete: [];
  cancel: [];
}>();

const { t } = useI18n();

const name = ref('');
const firstDay = ref<string | null>(null);
const lastDay = ref<string | null>(null);

// Only opening fills the form in: the list reloading meanwhile must not wipe
// what is being typed, and closing keeps it on screen until it is gone.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = props.dayOff?.name ?? '';
    firstDay.value = props.dayOff?.startDate ?? null;
    lastDay.value = props.dayOff?.endDate ?? null;
  },
  { immediate: true },
);

// Most days off are a single day, and none ends before it starts.
watch(firstDay, (first) => {
  if (first && (!lastDay.value || lastDay.value < first)) lastDay.value = first;
});

/** The list runs from today to the end of next year. */
const today = isoDate(new Date());
const latestDay = `${new Date().getFullYear() + 1}-12-31`;
const earliestDay = computed(() => {
  const start = props.dayOff?.startDate;
  return start && start < today ? start : today;
});

const entered = computed<SaveDayOffDto | null>(() =>
  name.value.trim() && firstDay.value && lastDay.value
    ? {
        name: name.value.trim(),
        startDate: firstDay.value,
        endDate: lastDay.value,
      }
    : null,
);

function submit() {
  if (entered.value) emit('save', entered.value);
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
    :loading="saving"
    :requirement="!!entered"
    @cancel="emit('cancel')"
  >
    <template #title>
      {{ dayOff ? t('schedule.days_off.edit') : t('schedule.days_off.new') }}
    </template>

    <template #content>
      <BaseFormGroup id="day-off-name">
        <BaseLabel for="day-off-name" required>{{
          t('schedule.days_off.fields.name.label')
        }}</BaseLabel>
        <BaseInput
          id="day-off-name"
          v-model="name"
          :maxlength="NAME_MAX_LENGTH"
          :placeholder="t('schedule.days_off.fields.name.placeholder')"
        />
      </BaseFormGroup>

      <div class="flex flex-col gap-4 sm:flex-row sm:gap-3">
        <BaseFormGroup id="day-off-first" class="min-w-0">
          <BaseLabel for="day-off-first" required>{{
            t('schedule.days_off.fields.first_day')
          }}</BaseLabel>
          <BaseDatePicker
            id="day-off-first"
            v-model="firstDay"
            :min="earliestDay"
            :max="latestDay"
          />
        </BaseFormGroup>
        <BaseFormGroup id="day-off-last" class="min-w-0">
          <BaseLabel for="day-off-last" required>{{
            t('schedule.days_off.fields.last_day')
          }}</BaseLabel>
          <BaseDatePicker
            id="day-off-last"
            v-model="lastDay"
            :min="firstDay ?? earliestDay"
            :max="latestDay"
          />
        </BaseFormGroup>
      </div>
    </template>

    <template v-if="dayOff" #secondary-action>
      <BaseButton
        surface
        form
        class="text-danger! md:mr-auto"
        :disabled="saving"
        @click="emit('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseButton>
    </template>

    <template #action-text>
      {{ dayOff ? t('common.actions.save') : t('common.actions.add') }}
    </template>
  </BaseModal>
</template>
