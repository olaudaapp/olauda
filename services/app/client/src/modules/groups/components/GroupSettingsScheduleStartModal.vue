<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  firstDayOf,
  formatStartDay,
  likelyStart,
  startRangeAfter,
  suggestedStart,
  type TimetableStart,
} from '@/modules/groups/utils/timetableStart';
import type { Schedule, Timetable } from '@/modules/schedule/types';

/** Asks from when on the changes to today's timetable hold. */
const props = defineProps<{
  /** The timetable that was changed; the question shows while there is one. */
  timetable: Timetable | null;
  schedule: Schedule;
  today: string;
}>();

const emit = defineEmits<{
  /** The day a new timetable starts on; none corrects the changed one. */
  answer: [startsOn: string | null];
  cancel: [];
}>();

const { t, locale } = useI18n();

const choice = ref<TimetableStart>('today');
const day = ref<string | null>(null);
/** Stays while the dialog closes. */
const changed = ref<Timetable | null>(null);

const range = computed(
  () =>
    changed.value &&
    startRangeAfter(props.schedule, changed.value, props.today),
);

watch(
  () => props.timetable,
  (timetable) => {
    if (!timetable) return;
    changed.value = timetable;
    choice.value = likelyStart(timetable, props.today);
    day.value = range.value && suggestedStart(range.value, props.today);
  },
  { immediate: true },
);

const formatDay = (date: string) =>
  formatStartDay(date, props.today, locale.value);

const options = computed(() => {
  const start = changed.value && firstDayOf(changed.value);
  return [
    {
      value: 'today' as const,
      label: t('schedule.timetables.start.options.today.label'),
      description: t('schedule.timetables.start.options.today.description'),
    },
    {
      value: 'date' as const,
      label: t('schedule.timetables.start.options.date.label'),
      description: t('schedule.timetables.start.options.date.description'),
    },
    {
      value: 'correction' as const,
      label: t('schedule.timetables.start.options.correction.label'),
      hint: start ? formatDay(start) : undefined,
      description: t(
        'schedule.timetables.start.options.correction.description',
      ),
    },
  ];
});

/** The start of the timetable that follows, which stays as it is. */
const nextStart = computed(() => {
  const { timetables } = props.schedule;
  const index = timetables.findIndex(({ id }) => id === changed.value?.id);
  return timetables[index + 1]?.startsOn ?? null;
});

function submit() {
  if (choice.value === 'today') emit('answer', props.today);
  else if (choice.value === 'correction') emit('answer', null);
  else if (day.value) emit('answer', day.value);
}
</script>

<template>
  <BaseModal
    :title="t('schedule.timetables.start.title')"
    :submit-text="t('common.actions.save')"
    :open="!!timetable"
    :submit="submit"
    :requirement="choice !== 'date' || !!day"
    @cancel="emit('cancel')"
  >
    <template #content>
      <BaseRadioList
        v-model="choice"
        :options="options"
        :label="t('schedule.timetables.start.title')"
      />
      <BaseFormGroup
        v-if="choice === 'date' && range"
        id="timetable-start"
        :label="t('schedule.timetables.fields.first_day')"
        class="mt-2"
      >
        <BaseDatePicker
          id="timetable-start"
          v-model="day"
          :min="range.min"
          :max="range.max"
        />
      </BaseFormGroup>
      <p v-if="nextStart" class="mt-3 type-secondary">
        {{
          t('schedule.timetables.start.next', { date: formatDay(nextStart) })
        }}
      </p>
    </template>
  </BaseModal>
</template>
