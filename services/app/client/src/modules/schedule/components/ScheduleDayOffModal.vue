<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatStartDay } from '@/modules/groups/utils/timetableStart';
import type { AddedDays, Schedule } from '@/modules/schedule/types';
import { timetablesBetween } from '@/modules/schedule/utils/timetables';
import { isoDate } from '@/common/utils/isoDate';
import { useFormCancel } from '@/shell/composables/useFormCancel';

/** Mirrors the server's limit in `common::names`. */
const NAME_MAX_LENGTH = 60;

const props = defineProps<{
  open: boolean;
  /** The days being edited; new ones without them. */
  days: AddedDays | null;
  /** The group's, which says when days can have shorter lessons instead of none. */
  schedule: Schedule | undefined;
  saving: boolean;
}>();

const emit = defineEmits<{
  save: [days: AddedDays];
  delete: [];
  cancel: [];
}>();

const { t, locale } = useI18n();

const kind = ref<AddedDays['kind']>('off');
const name = ref('');
const firstDay = ref<string | null>(null);
const lastDay = ref<string | null>(null);

const inputs = () =>
  JSON.stringify([kind.value, name.value, firstDay.value, lastDay.value]);
let openedInputs = inputs();

// Only opening fills the form in: the list reloading meanwhile must not wipe
// what is being typed, and closing keeps it on screen until it is gone.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    kind.value = props.days?.kind ?? 'off';
    name.value = props.days?.kind === 'off' ? props.days.name : '';
    firstDay.value = props.days?.startDate ?? null;
    lastDay.value = props.days?.endDate ?? null;
    openedInputs = inputs();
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
  const start = props.days?.startDate;
  return start && start < today ? start : today;
});

const offersShortDays = computed(
  () =>
    !!props.schedule &&
    timetablesBetween(props.schedule, today, latestDay).some(
      ({ config }) => config.shortDay,
    ),
);

/** Short days change nothing under a timetable without shorter times. */
const shortTimesMissing = computed(() => {
  if (
    kind.value !== 'short' ||
    !props.schedule ||
    !firstDay.value ||
    !lastDay.value
  ) {
    return '';
  }
  const without = timetablesBetween(
    props.schedule,
    firstDay.value > today ? firstDay.value : today,
    lastDay.value,
  ).find(({ config }) => !config.shortDay);
  if (!without) return '';
  return without.startsOn && without.startsOn > today
    ? t('schedule.short_days.turned_off.from', {
        date: formatStartDay(without.startsOn, today, locale.value),
      })
    : t('schedule.short_days.turned_off.current');
});

const kinds = computed(() => [
  { value: 'off' as const, label: t('schedule.days_off.no_school') },
  { value: 'short' as const, label: t('schedule.short_days.value') },
]);

const title = computed(() => {
  if (kind.value === 'short') {
    return props.days
      ? t('schedule.short_days.edit')
      : t('schedule.short_days.new');
  }
  return props.days ? t('schedule.days_off.edit') : t('schedule.days_off.new');
});

const entered = computed<AddedDays | null>(() => {
  if (!firstDay.value || !lastDay.value) return null;
  const range = { startDate: firstDay.value, endDate: lastDay.value };
  if (kind.value === 'short') return { kind: 'short', ...range };
  return name.value.trim()
    ? { kind: 'off', name: name.value.trim(), ...range }
    : null;
});

function submit() {
  if (entered.value) emit('save', entered.value);
}

const requestCancel = useFormCancel(
  () => inputs() !== openedInputs,
  () => emit('cancel'),
);
</script>

<template>
  <BaseModal
    :title="title"
    :submit-text="days ? t('common.actions.save') : t('common.actions.add')"
    :open="open"
    :submit="submit"
    :loading="saving"
    :error="shortTimesMissing"
    :requirement="!!entered && !shortTimesMissing"
    @cancel="requestCancel"
  >
    <template #content>
      <BaseRadioGroup
        v-if="offersShortDays && !days"
        v-model="kind"
        class="mb-4"
        :options="kinds"
        :label="t('schedule.days_off.fields.kind')"
      />
      <BaseFormGroup
        v-if="kind === 'off'"
        id="day-off-name"
        :label="t('schedule.days_off.fields.name.label')"
        required
      >
        <BaseInput
          id="day-off-name"
          v-model="name"
          :maxlength="NAME_MAX_LENGTH"
          :placeholder="t('schedule.days_off.fields.name.placeholder')"
        />
      </BaseFormGroup>

      <div class="flex flex-col gap-4 sm:flex-row sm:gap-3">
        <BaseFormGroup
          id="day-off-first"
          :label="t('schedule.days_off.fields.first_day')"
          required
          class="min-w-0"
        >
          <BaseDatePicker
            id="day-off-first"
            v-model="firstDay"
            :min="earliestDay"
            :max="latestDay"
          />
        </BaseFormGroup>
        <BaseFormGroup
          id="day-off-last"
          :label="t('schedule.days_off.fields.last_day')"
          required
          class="min-w-0"
        >
          <BaseDatePicker
            id="day-off-last"
            v-model="lastDay"
            :min="firstDay ?? earliestDay"
            :max="latestDay"
          />
        </BaseFormGroup>
      </div>
    </template>

    <template v-if="days" #secondary-action>
      <BaseButton
        form
        variant="danger"
        class="md:mr-auto"
        :disabled="saving"
        @click="emit('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
