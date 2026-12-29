import type { FileDraftDto } from '@/api/schema';
import { computed, ref, watch, type Ref } from 'vue';
import type { Task, TaskCategory, TaskType } from '@/modules/tasks/types';
import { dueSlotOn, nextLessonDay } from '@/modules/tasks/utils/dueLesson';
import {
  allowsIndividualDates,
  defaultLatestDate,
  listedDueDate,
  resolveDueTime,
  type DuePeriod,
  type DueTimeChoice,
  type TaskTiming,
} from '@/modules/tasks/utils/taskTiming';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { slotStartMinutes } from '@/modules/schedule/utils/slotTimes';
import { timesOn } from '@/modules/schedule/utils/timetables';
import { parseIsoDate } from '@/common/utils/isoDate';
import { daysSinceMonday } from '@/modules/schedule/utils/weekday';
import { useTaskFormCalendar } from './useTaskFormCalendar';

/** How far ahead a subject's next lesson can lie for a new task to move there. */
const LESSON_LOOKAHEAD_DAYS = 14;

export interface TaskFormTimingOptions {
  groupId: Readonly<Ref<string>>;
  category: Readonly<Ref<TaskCategory>>;
  type: Readonly<Ref<TaskType | null>>;
  /** The group's subject chosen, with its course; null while there is none. */
  subject: Readonly<Ref<Pick<Task, 'subjectId' | 'courseId'> | null>>;
  /** YYYY-MM-DD */
  initialDate: string;
  /** The form opened on a day of its own, which a subject leaves alone. */
  dateGiven: boolean;
  /** Existing task timing when editing, so the form starts with saved values. */
  initial?: Pick<Task, 'dueTime' | 'individualDates' | 'lengthMins'> | null;
  now: Date;
}

/**
 * When a task in the form is due: its day and the time on it, or, for exams
 * students take in turns, the days their dates lie within; and how long an
 * exam takes. Until a day is picked, the task follows its subject to the
 * subject's next lesson.
 */
export function useTaskFormTiming({
  groupId,
  category,
  type,
  subject,
  initialDate,
  dateGiven,
  initial,
  now,
}: TaskFormTimingOptions) {
  const shownDate = ref(initialDate);
  const datePicked = ref(dateGiven);

  /** The day, or the first day of a range. Picking one stops it following the subject. */
  const date = computed<string | null>({
    get: () => shownDate.value,
    set: (picked) => {
      if (!picked) return;
      shownDate.value = picked;
      datePicked.value = true;
    },
  });

  const calendar = useTaskFormCalendar(
    groupId,
    shownDate,
    now,
    LESSON_LOOKAHEAD_DAYS,
  );

  const nextLessonDate = computed(() =>
    subject.value
      ? nextLessonDay(subject.value, calendar.value, now, LESSON_LOOKAHEAD_DAYS)
      : null,
  );

  watch(
    nextLessonDate,
    (next) => {
      if (!datePicked.value) shownDate.value = next ?? initialDate;
    },
    { immediate: true },
  );

  /** The period of the subject's lesson on the day, if it has one. */
  const lessonSlot = computed(() =>
    subject.value
      ? dueSlotOn(subject.value, shownDate.value, calendar.value)
      : null,
  );

  const timeChoice = ref<DueTimeChoice>(initial?.dueTime ?? { kind: 'lesson' });
  const dueTime = computed(() =>
    resolveDueTime(timeChoice.value, lessonSlot.value),
  );

  const periods = computed<DuePeriod[]>(() => {
    const times = timesOn(calendar.value, shownDate.value);
    const weekday = daysSinceMonday(parseIsoDate(shownDate.value)) + 1;
    return Array.from({ length: times.totalSlots }, (_, index) => ({
      slot: index + 1,
      start: formatTimeOfDay(slotStartMinutes(times, weekday, index + 1)),
    }));
  });

  const isExam = computed(() => category.value === 'exam');
  const canHaveIndividualDates = computed(() =>
    allowsIndividualDates(type.value),
  );
  const individualDatesOn = ref(!!initial?.individualDates);
  const hasIndividualDates = computed(
    () => canHaveIndividualDates.value && individualDatesOn.value,
  );
  const individualDatesInLessons = ref(
    initial?.individualDates?.inLessons ?? true,
  );

  const pickedLatestDate = ref<string | null>(
    initial?.individualDates?.latestDate ?? null,
  );
  /** Follows the earliest day until it is picked. */
  const latestDate = computed<string | null>({
    get: () => pickedLatestDate.value ?? defaultLatestDate(shownDate.value),
    set: (picked) => {
      if (picked) pickedLatestDate.value = picked;
    },
  });

  /** In minutes; null while not given. */
  const lengthMins = ref<number | null>(initial?.lengthMins ?? null);

  /** Everything the form asks about when the task is due. */
  const timing = computed<TaskTiming>(() => ({
    due: hasIndividualDates.value
      ? {
          kind: 'individual',
          earliest: shownDate.value,
          latest: latestDate.value ?? shownDate.value,
          inLessons: individualDatesInLessons.value,
        }
      : { kind: 'day', date: shownDate.value, time: dueTime.value },
    lengthMins: isExam.value ? lengthMins.value : null,
  }));

  /** The one day the task is saved and listed with, YYYY-MM-DD. */
  const dueDate = computed(() => listedDueDate(timing.value.due));

  const choices = () =>
    JSON.stringify([
      timeChoice.value,
      lengthMins.value,
      individualDatesOn.value,
      individualDatesInLessons.value,
      pickedLatestDate.value,
    ]);
  const openedChoices = choices();
  /** Whether anything of it was picked; a day that follows its subject was not. */
  const isChanged = computed(
    () =>
      (dateGiven ? shownDate.value !== initialDate : datePicked.value) ||
      choices() !== openedChoices,
  );

  const draftFields = {
    time: timeChoice,
    length: lengthMins,
    range: individualDatesOn,
    latest: latestDate,
    inLessons: individualDatesInLessons,
  };

  function applyDraft(
    suggestion: FileDraftDto,
    untouched: (key: keyof typeof draftFields) => boolean,
  ) {
    if (
      suggestion.lengthMins &&
      untouched('length') &&
      lengthMins.value === null
    ) {
      lengthMins.value = suggestion.lengthMins;
    }
    if (!untouched('range') || individualDatesOn.value) return;
    if (suggestion.dueDate && !datePicked.value)
      date.value = suggestion.dueDate;
    if (suggestion.dueDate && date.value !== suggestion.dueDate) return;
    if (!untouched('time') || initial?.dueTime) return;
    const dates = suggestion.individualDates;
    if (
      dates &&
      canHaveIndividualDates.value &&
      untouched('latest') &&
      untouched('inLessons')
    ) {
      individualDatesOn.value = true;
      latestDate.value = dates.latestDate;
      individualDatesInLessons.value = dates.inLessons;
    } else if (suggestion.dueTime) {
      timeChoice.value = suggestion.dueTime;
    }
  }

  return {
    date,
    draftFields,
    applyDraft,
    latestDate,
    lessonSlot,
    timeChoice,
    periods,
    isExam,
    canHaveIndividualDates,
    individualDatesOn,
    hasIndividualDates,
    individualDatesInLessons,
    lengthMins,
    timing,
    dueDate,
    isChanged,
  };
}
