import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useI18n } from 'vue-i18n';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { Substitution } from '@/modules/schedule/types';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';
import {
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { addDays, isoDate, mondayOf } from '@/modules/schedule/utils/weekday';
import {
  currentOccurrence,
  latestStartedOccurrence,
  lessonDay,
  recentOccurrences,
  type LessonOccurrence,
  type LessonSubject,
  type OccurrenceSchedule,
} from '@/modules/notes/utils/noteLessons';
import type { NoteLesson } from '@/modules/notes/types';
import { useNoteDay } from './useNoteDay';

/** How far back the form offers lessons; older ones are rarely written up. */
const WEEKS_OFFERED = 4;

const NO_SUBSTITUTIONS: readonly Substitution[] = [];

/** The value of a lesson in a select, and back. */
export const lessonOptionValue = ({ lessonId, date }: NoteLesson) =>
  `${lessonId}@${date}`;

/**
 * The lessons of a group a note can be linked to: those of the chosen
 * subject in the last weeks, and the one that is on now.
 */
export function useNoteLessonOptions(
  groupId: MaybeRefOrGetter<string>,
  subject: MaybeRefOrGetter<LessonSubject | null>,
) {
  const i18n = useI18n();
  const { findGroup } = useGroups();
  const { formatDay } = useNoteDay();

  const now = new Date();
  const thisMonday = mondayOf(now);
  const weeks = {
    from: isoDate(addDays(thisMonday, -7 * (WEEKS_OFFERED - 1))),
    to: isoDate(thisMonday),
  };

  const lessons = useQuery(computed(() => scheduleQuery(toValue(groupId))));
  const substitutions = useQuery(
    computed(() => substitutionsQuery(toValue(groupId), weeks)),
  );

  const schedule = computed<OccurrenceSchedule>(() => {
    const subs = substitutions.data.value ?? NO_SUBSTITUTIONS;
    return {
      lessons: lessons.data.value?.lessons ?? [],
      abWeeks: lessons.data.value?.abWeeks ?? null,
      substitutionsOfWeek: (weekStart) =>
        subs.filter((sub) => sub.weekStart === weekStart),
    };
  });

  const scheduleConfig = computed(() =>
    scheduleConfigOrDefault(findGroup(toValue(groupId))?.scheduleConfig),
  );

  const occurrences = computed<LessonOccurrence[]>(() => {
    const chosen = toValue(subject);
    return chosen
      ? recentOccurrences(schedule.value, chosen, now, WEEKS_OFFERED)
      : [];
  });

  /** The lesson on now, of the chosen subject if there is one. */
  const current = computed(() =>
    currentOccurrence(
      schedule.value,
      scheduleConfig.value,
      now,
      toValue(subject) ?? undefined,
    ),
  );

  /** The chosen subject's latest lesson that has started, on any day. */
  const latest = computed(() => {
    const chosen = toValue(subject);
    return chosen
      ? latestStartedOccurrence(
          schedule.value,
          scheduleConfig.value,
          chosen,
          now,
          WEEKS_OFFERED,
        )
      : null;
  });

  /** Lessons and their changes are known, so the options are complete. */
  const ready = computed(
    () => lessons.data.value !== undefined && !substitutions.isPending.value,
  );

  const formatLessonDay = (lesson: Pick<NoteLesson, 'date'>) =>
    formatDay(lessonDay(lesson), 'short');

  function periodLabel({ firstSlot, lastSlot }: LessonOccurrence): string {
    return firstSlot === lastSlot
      ? i18n.t('schedule.period', { slot: firstSlot })
      : i18n.t('schedule.periods', { first: firstSlot, last: lastSlot });
  }

  const options = computed<UnitOption[]>(() =>
    occurrences.value.map((occurrence) => ({
      label: formatLessonDay(occurrence),
      hint: periodLabel(occurrence),
      value: lessonOptionValue(occurrence),
    })),
  );

  return {
    occurrences,
    options,
    current,
    latest,
    ready,
    formatLessonDay,
  };
}
