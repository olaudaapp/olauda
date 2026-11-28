<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import type {
  DuePeriod,
  DueTimeChoice,
} from '@/modules/tasks/utils/taskTiming';

const model = defineModel<DueTimeChoice>({ required: true });

const props = defineProps<{
  /** The period of the subject's lesson on the day, if it has one. */
  lessonSlot: number | null;
  periods: readonly DuePeriod[];
  /** An exam is at another time rather than due by a deadline. */
  exam: boolean;
}>();

const { t } = useI18n();

const periodName = (slot: number) => t('schedule.period', { slot });

/** Without the subject's lesson that day, nothing is chosen yet. */
const shownKind = computed(() =>
  model.value.kind === 'lesson' && props.lessonSlot === null
    ? null
    : model.value.kind,
);

const options = computed<UnitOption[]>(() => {
  const choice = model.value;
  // "Other" only reads right beside the subject's own lesson.
  const hasLesson = props.lessonSlot !== null;
  return [
    ...(props.lessonSlot === null
      ? []
      : [
          {
            value: 'lesson',
            label: t('tasks.timing.options.lesson'),
            hint: periodName(props.lessonSlot),
          },
        ]),
    {
      value: 'period',
      label: hasLesson
        ? t('tasks.timing.options.other_period')
        : t('tasks.timing.options.period'),
      hint: choice.kind === 'period' ? periodName(choice.slot) : undefined,
    },
    {
      value: 'time',
      label: !props.exam
        ? t('tasks.timing.options.deadline')
        : hasLesson
          ? t('tasks.timing.options.other_time')
          : t('tasks.timing.options.time'),
      hint:
        choice.kind === 'time' ? formatTimeOfDay(choice.minutes) : undefined,
    },
  ];
});

const pickedMinutes = computed<number | null>({
  get: () => (model.value.kind === 'time' ? model.value.minutes : null),
  set: (minutes) => {
    if (minutes !== null) model.value = { kind: 'time', minutes };
  },
});

const isPickedPeriod = (slot: number) =>
  model.value.kind === 'period' && model.value.slot === slot;
</script>

<template>
  <BaseSelect :model-value="shownKind" :options="options">
    <template #option="{ option, active, select }">
      <BaseMenuButton
        v-if="option.value === 'lesson'"
        type="button"
        is-select
        :active="active"
        @click="
          model = { kind: 'lesson' };
          select();
        "
      >
        {{ option.label }}
        <template #value>{{ option.hint }}</template>
      </BaseMenuButton>

      <BaseSubmenu v-else-if="option.value === 'period'" :label="option.label">
        <template v-if="option.hint" #value>{{ option.hint }}</template>
        <BaseMenuButton
          v-for="period in periods"
          :key="period.slot"
          type="button"
          is-select
          :active="isPickedPeriod(period.slot)"
          @click="
            model = { kind: 'period', slot: period.slot };
            select();
          "
        >
          {{ periodName(period.slot) }}
          <span class="text-on-ghost-muted">{{ period.start }}</span>
        </BaseMenuButton>
      </BaseSubmenu>

      <BaseSubmenu v-else :label="option.label">
        <template v-if="option.hint" #value>{{ option.hint }}</template>
        <BaseMenuTimePicker v-model="pickedMinutes" @complete="select()" />
      </BaseSubmenu>
    </template>
  </BaseSelect>
</template>
