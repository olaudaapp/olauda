import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useI18n } from 'vue-i18n';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import { useHolidays } from '@/modules/schedule/composables/useHolidays';
import {
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { scheduleOfGroup } from '@/modules/schedule/utils/timetables';
import { addDays, isoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';
import {
  currentOccurrence,
  lessonDay,
  nextOccurrence,
  recentOccurrences,
  type LessonOccurrence,
  type LessonSubject,
  type OccurrenceSchedule,
} from '@/modules/notes/utils/noteLessons';
import type { NoteLesson } from '@/modules/notes/types';
import { useNoteDay } from './useNoteDay';
import { periodsLabel } from '@/modules/schedule/utils/lesson';

/** How far back the form offers lessons; older ones are rarely written up. */
const WEEKS_OFFERED = 4;

/** Past the longest summer holidays, whose first lesson is the next one too. */
const WEEKS_TO_NEXT_LESSON = 15;

/** The value of a lesson in a select, and back. */
export const lessonOptionValue = ({ lessonId, date }: NoteLesson) =>
  `${lessonId}@${date}`;

/**
 * The lessons of a group a note can be linked to: the chosen subject's next
 * one and those of the last weeks, and the lesson that is on now.
 */
export function useNoteLessonOptions(
  groupId: MaybeRefOrGetter<string>,
  subject: MaybeRefOrGetter<LessonSubject | null>,
) {
  const i18n = useI18n();
  const { formatDay } = useNoteDay();

  const now = new Date();
  const firstMonday = addDays(mondayOf(now), -7 * (WEEKS_OFFERED - 1));
  const lastMonday = addDays(mondayOf(now), 7 * WEEKS_TO_NEXT_LESSON);

  const lessons = useQuery(computed(() => scheduleQuery(toValue(groupId))));
  const substitutions = useQuery(
    computed(() =>
      substitutionsQuery(toValue(groupId), {
        from: isoDate(firstMonday),
        to: isoDate(lastMonday),
      }),
    ),
  );
  const daysOff = useHolidays(groupId, [
    firstMonday.getFullYear(),
    addDays(lastMonday, 6).getFullYear(),
  ]);

  // A lesson the form picks by itself stays picked, so none shows before it is
  // known whether it was cancelled or on a day off.
  const schedule = computed<OccurrenceSchedule>(() => {
    const isKnown = !substitutions.isPending.value && !daysOff.isPending.value;
    return {
      ...((isKnown && lessons.data.value) || scheduleOfGroup(null)),
      substitutionsOfWeek: (weekStart) =>
        (substitutions.data.value ?? []).filter(
          (sub) => sub.weekStart === weekStart,
        ),
      holidays: daysOff.holidays.value,
    };
  });

  const recent = computed<LessonOccurrence[]>(() => {
    const chosen = toValue(subject);
    return chosen
      ? recentOccurrences(schedule.value, chosen, now, WEEKS_OFFERED)
      : [];
  });

  const next = computed(() => {
    const chosen = toValue(subject);
    return chosen
      ? nextOccurrence(schedule.value, chosen, now, WEEKS_TO_NEXT_LESSON)
      : null;
  });

  /** The latest first, so the next lesson leads. */
  const occurrences = computed(() =>
    next.value ? [next.value, ...recent.value] : recent.value,
  );

  /** The lesson on now, of the chosen subject if there is one. */
  const current = computed(() =>
    currentOccurrence(schedule.value, now, toValue(subject) ?? undefined),
  );

  /** The chosen subject's latest lesson that has started, on any day. */
  const latest = computed(() => recent.value[0] ?? null);

  const formatLessonDay = (lesson: Pick<NoteLesson, 'date'>) =>
    formatDay(lessonDay(lesson), 'short');

  const options = computed<UnitOption[]>(() =>
    occurrences.value.map((occurrence) => {
      const day = formatLessonDay(occurrence);
      const value = lessonOptionValue(occurrence);
      return occurrence === next.value
        ? { label: i18n.t('notes.lesson.next', { day }), value }
        : { label: day, hint: periodsLabel(occurrence, i18n.t), value };
    }),
  );

  return {
    occurrences,
    options,
    current,
    latest,
    formatLessonDay,
  };
}
