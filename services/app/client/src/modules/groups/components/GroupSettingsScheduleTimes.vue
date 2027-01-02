<script setup lang="ts">
import { computed, h, ref, watch, type FunctionalComponent } from 'vue';
import { useI18n } from 'vue-i18n';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { PlusIcon, ResetIcon } from '@/common/icons';
import type { ScheduleConfig } from '@/modules/schedule/types';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { breaksOn } from '@/modules/schedule/utils/breaks';
import {
  MAX_SLOTS,
  type useScheduleConfigForm,
} from '@/modules/groups/composables/useScheduleConfigForm';
import { useScheduleTimeFields } from '@/modules/groups/composables/useScheduleTimeFields';
import GroupSettingsScheduleDayPlan from './GroupSettingsScheduleDayPlan.vue';
import GroupSettingsScheduleTimeFields from './GroupSettingsScheduleTimeFields.vue';

const props = withDefaults(
  defineProps<{
    /** The times being edited, shown while `editable`; otherwise the saved ones. */
    times: ReturnType<typeof useScheduleConfigForm>;
    editable?: boolean;
    /** The weekdays breaks can be set for; the group's school days by default. */
    schoolDays?: readonly number[];
    /** The fewest periods a day can have, so none with a lesson drops out. */
    minSlots?: number;
  }>(),
  { editable: false, minSlots: 1 },
);

const { t, locale } = useI18n();
const { days: groupDays, formatDayName } = useScheduleDisplay();
const days = computed(() => props.schoolDays ?? groupDays.value);

const {
  saved: scheduleConfig,
  form,
  shownDay,
  draftConfig,
  daysWithOwnBreaks,
  shownBreaks,
  newBreakSlot,
  addBreak,
  setBreakMinutes,
  removeBreak,
  moveBreak,
  resetBreaksOn,
} = props.times;

const fields = useScheduleTimeFields();

/** The day's settings, each with a stepper while they are being edited. */
const dayFields = computed(() => {
  const config = props.editable ? form.value : scheduleConfig.value;
  return [
    fields.startTime(config, (time) => (form.value.startTime = time)),
    {
      label: t('schedule.config.periods_per_day'),
      value: String(config.totalSlots),
      stepper: {
        modelValue: config.totalSlots,
        min: props.minSlots,
        max: MAX_SLOTS,
        step: 1,
        decrementLabel: t('schedule.actions.fewer_periods'),
        incrementLabel: t('schedule.actions.more_periods'),
      },
      set: (slots: number) => {
        form.value.totalSlots = slots;
      },
    },
    fields.lessonLength(
      config,
      (minutes) => (form.value.lessonDurationMins = minutes),
    ),
  ];
});

const EVERYONE_TAB = 'everyone';

/** Marks a day with breaks of its own in the day tabs. */
const OwnBreaksDot: FunctionalComponent = () =>
  h('span', { class: 'size-1.5 mr-1.5 rounded-full bg-current' });

const dayTabsOf = (
  shownDays: readonly number[],
  ownDays: readonly number[],
  weekday: 'long' | 'short',
): NavItem[] => [
  {
    id: EVERYONE_TAB,
    label: t('schedule.config.standard'),
  },
  ...shownDays.map((day) => ({
    id: String(day),
    label: formatDayName(day, weekday),
    icon: ownDays.includes(day) ? OwnBreaksDot : undefined,
  })),
];

const tabIdOf = (day: number | null) =>
  day === null ? EVERYONE_TAB : String(day);
const dayOfTab = (id: string) => (id === EVERYONE_TAB ? null : Number(id));

const listFormat = computed(
  () => new Intl.ListFormat(locale.value, { type: 'conjunction' }),
);

/** Which days the breaks on show apply to. */
function breaksHint(config: ScheduleConfig, day: number | null) {
  if (day !== null) {
    return config.dayBreaks[day]
      ? t('schedule.config.day_has_own_breaks', { day: formatDayName(day) })
      : t('schedule.config.day_follows_standard', { day: formatDayName(day) });
  }
  const everyonesDays = days.value.filter(
    (ownDay) => !config.dayBreaks[ownDay],
  );
  if (everyonesDays.length === days.value.length)
    return t('schedule.config.every_day');
  if (everyonesDays.length === 0) return t('schedule.config.no_day');
  return t('schedule.config.only_days', {
    days: listFormat.value.format(
      everyonesDays.map((everyonesDay) => formatDayName(everyonesDay)),
    ),
  });
}

const editTabs = computed(() =>
  dayTabsOf(days.value, daysWithOwnBreaks.value, 'short'),
);
const planTitle = computed(() =>
  t(props.editable ? 'schedule.config.breaks' : 'schedule.config.day_plan'),
);
const shownTimes = computed(() =>
  props.editable ? draftConfig.value : scheduleConfig.value,
);
const editHint = computed(() => breaksHint(draftConfig.value, shownDay.value));

const savedDaysWithOwnBreaks = computed(() =>
  days.value.filter((day) => scheduleConfig.value.dayBreaks[day]),
);
const savedShownDayChoice = ref<number | null>(null);
/** The day picked to look at, unless its own breaks have since gone. */
const savedShownDay = computed(() =>
  savedShownDayChoice.value !== null &&
  savedDaysWithOwnBreaks.value.includes(savedShownDayChoice.value)
    ? savedShownDayChoice.value
    : null,
);
const savedTabs = computed(() =>
  dayTabsOf(savedDaysWithOwnBreaks.value, [], 'long'),
);
const savedBreaks = computed(() =>
  savedShownDay.value === null
    ? scheduleConfig.value.breaks
    : breaksOn(scheduleConfig.value, savedShownDay.value),
);

// Editing starts on the day being looked at.
watch(
  () => props.editable,
  (editable) => {
    if (editable) shownDay.value = savedShownDay.value;
  },
);
</script>

<template>
  <div class="@container">
    <GroupSettingsScheduleTimeFields
      class="mt-4 mb-8"
      :fields="dayFields"
      :editable="editable"
    />

    <!-- One plan for both modes, so its controls come and go with editing. -->
    <section class="flex flex-col gap-3 max-w-form" :aria-label="planTitle">
      <span class="text-sm font-medium text-on-ghost">{{ planTitle }}</span>

      <template v-if="editable">
        <BaseTabs
          :items="editTabs"
          :active-id="tabIdOf(shownDay)"
          :label="planTitle"
          @change="(id) => (shownDay = dayOfTab(id))"
        />

        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-8">
          <p class="flex-1 min-w-48 type-secondary">
            {{ editHint }}
          </p>
          <BaseButton
            v-if="shownDay !== null && draftConfig.dayBreaks[shownDay]"
            :icon="ResetIcon"
            @click="resetBreaksOn(shownDay)"
          >
            {{ t('schedule.actions.use_standard_breaks') }}
          </BaseButton>
          <BaseButton
            :icon="PlusIcon"
            :disabled="newBreakSlot === null"
            @click="addBreak"
          >
            {{ t('schedule.actions.add_break') }}
          </BaseButton>
        </div>
      </template>

      <template v-else-if="savedDaysWithOwnBreaks.length">
        <BaseTabs
          :items="savedTabs"
          :active-id="tabIdOf(savedShownDay)"
          :label="planTitle"
          @change="(id) => (savedShownDayChoice = dayOfTab(id))"
        />
        <p class="type-secondary">
          {{ breaksHint(scheduleConfig, savedShownDay) }}
        </p>
      </template>

      <GroupSettingsScheduleDayPlan
        :editable="editable"
        :times="shownTimes"
        :total-slots="shownTimes.totalSlots"
        :breaks="editable ? shownBreaks : savedBreaks"
        @set-minutes="setBreakMinutes"
        @remove="removeBreak"
        @move="moveBreak"
      />
    </section>
  </div>
</template>
