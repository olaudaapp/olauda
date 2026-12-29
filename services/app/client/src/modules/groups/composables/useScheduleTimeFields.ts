import { useI18n } from 'vue-i18n';
import {
  formatTimeOfDay,
  minutesSinceMidnight,
} from '@/common/utils/timeOfDay';
import type { DayTimes } from '@/modules/schedule/utils/slotTimes';
import { MIN_LESSON_MINS } from './useScheduleConfigForm';

const TIME_STEP_MINS = 5;
const LATEST_START_MINS = 24 * 60 - TIME_STEP_MINS;
const MAX_LESSON_MINS = 120;

/** One of a day's settings, with the stepper that changes it. */
export interface ScheduleTimeField {
  label: string;
  value: string;
  stepper: {
    modelValue: number;
    min: number;
    max: number;
    step: number;
    decrementLabel: string;
    incrementLabel: string;
  };
  set: (value: number) => void;
}

/** The settings every kind of day has: when it starts and how long a lesson is. */
export function useScheduleTimeFields() {
  const { t } = useI18n();

  return {
    startTime: (
      { startTime }: DayTimes,
      set: (time: string) => void,
    ): ScheduleTimeField => ({
      label: t('schedule.config.start_time'),
      value: startTime,
      stepper: {
        modelValue: minutesSinceMidnight(startTime),
        min: 0,
        max: LATEST_START_MINS,
        step: TIME_STEP_MINS,
        decrementLabel: t('schedule.actions.earlier'),
        incrementLabel: t('schedule.actions.later'),
      },
      set: (minutes) => set(formatTimeOfDay(minutes)),
    }),
    lessonLength: (
      { lessonDurationMins }: DayTimes,
      set: (minutes: number) => void,
    ): ScheduleTimeField => ({
      label: t('schedule.config.lesson_length'),
      value: t('schedule.minutes', { minutes: lessonDurationMins }),
      stepper: {
        modelValue: lessonDurationMins,
        min: MIN_LESSON_MINS,
        max: MAX_LESSON_MINS,
        step: TIME_STEP_MINS,
        decrementLabel: t('schedule.actions.shorter'),
        incrementLabel: t('schedule.actions.longer'),
      },
      set,
    }),
  };
}
