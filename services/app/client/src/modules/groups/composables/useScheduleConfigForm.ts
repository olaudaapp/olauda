import { computed, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
import type { ScheduleBreaks, ScheduleConfig } from '@/modules/schedule/types';
import {
  breaksOn,
  nextBreakSlot,
  withBreaksOn,
  withTidyBreaks,
} from '@/modules/schedule/utils/breaks';
import { WEEKDAYS } from '@/modules/schedule/utils/weekday';

export const MAX_SLOTS = 15;
export const MIN_LESSON_MINS = 10;
const DEFAULT_BREAK_MINS = 15;
/** How much shorter the lessons of a short day are at first, as at many schools. */
const SHORT_DAY_CUT_MINS = 15;

const formOf = (config: ScheduleConfig): ScheduleConfig => ({
  ...config,
  dayBreaks: { ...config.dayBreaks },
  shortDay: config.shortDay && { ...config.shortDay },
});

function withoutBreakAfter(
  breaks: ScheduleBreaks,
  slot: number,
): ScheduleBreaks {
  return Object.fromEntries(
    Object.entries(breaks).filter(([breakSlot]) => Number(breakSlot) !== slot),
  );
}

/** Changes the breaks between the periods of one kind of day. */
function useBreaksForm(
  breaks: MaybeRefOrGetter<ScheduleBreaks>,
  totalSlots: MaybeRefOrGetter<number>,
  setBreaks: (breaks: ScheduleBreaks) => void,
) {
  const newBreakSlot = computed(() =>
    nextBreakSlot(toValue(breaks), toValue(totalSlots)),
  );

  function addBreak() {
    const slot = newBreakSlot.value;
    if (slot === null) return;
    setBreaks({ ...toValue(breaks), [slot]: DEFAULT_BREAK_MINS });
  }

  const setBreakMinutes = (afterSlot: number, minutes: number) =>
    setBreaks({ ...toValue(breaks), [afterSlot]: minutes });

  const removeBreak = (afterSlot: number) =>
    setBreaks(withoutBreakAfter(toValue(breaks), afterSlot));

  function moveBreak(afterSlot: number, toSlot: number) {
    const minutes = toValue(breaks)[afterSlot];
    if (minutes === undefined) return;
    setBreaks({
      ...withoutBreakAfter(toValue(breaks), afterSlot),
      [toSlot]: minutes,
    });
  }

  return { newBreakSlot, addBreak, setBreakMinutes, removeBreak, moveBreak };
}

/**
 * The configuration being edited, with the breaks of one day or, as `null`,
 * everyone's breaks on show. Changing the breaks shown changes only theirs.
 */
export function useScheduleConfigForm(saved: Ref<ScheduleConfig>) {
  const form = ref<ScheduleConfig>(formOf(saved.value));
  const shownDay = ref<number | null>(null);

  function reset() {
    form.value = formOf(saved.value);
    shownDay.value = null;
  }

  /** The form as the server stores it. */
  const draftConfig = computed(() => withTidyBreaks(form.value));

  const daysWithOwnBreaks = computed(() =>
    WEEKDAYS.filter((day) => draftConfig.value.dayBreaks[day]),
  );

  const shownBreaks = computed(() =>
    shownDay.value === null
      ? draftConfig.value.breaks
      : breaksOn(draftConfig.value, shownDay.value),
  );

  function setBreaksOn(day: number | null, breaks: ScheduleBreaks) {
    const { breaks: everyones, dayBreaks } = withBreaksOn(
      draftConfig.value,
      day,
      breaks,
    );
    form.value = { ...form.value, breaks: everyones, dayBreaks };
  }

  const totalSlots = () => draftConfig.value.totalSlots;

  const resetBreaksOn = (day: number) =>
    setBreaksOn(day, draftConfig.value.breaks);

  /** Turned on, short days are a shorter version of the others to go on from. */
  const hasShortDay = computed({
    get: () => !!form.value.shortDay,
    set: (isOn) => {
      const { startTime, lessonDurationMins, breaks } = draftConfig.value;
      form.value.shortDay = isOn
        ? {
            startTime,
            lessonDurationMins: Math.max(
              MIN_LESSON_MINS,
              lessonDurationMins - SHORT_DAY_CUT_MINS,
            ),
            breaks: { ...breaks },
          }
        : null;
    },
  });
  const shortBreaks = computed(() => draftConfig.value.shortDay?.breaks ?? {});

  return {
    /** What was saved last. */
    saved,
    form,
    shownDay,
    draftConfig,
    daysWithOwnBreaks,
    shownBreaks,
    reset,
    ...useBreaksForm(shownBreaks, totalSlots, (breaks) =>
      setBreaksOn(shownDay.value, breaks),
    ),
    resetBreaksOn,
    hasShortDay,
    shortBreaks,
    shortBreaksForm: useBreaksForm(shortBreaks, totalSlots, (breaks) => {
      if (form.value.shortDay) form.value.shortDay.breaks = breaks;
    }),
  };
}
