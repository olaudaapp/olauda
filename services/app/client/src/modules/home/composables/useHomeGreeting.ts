import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useSchoolHolidayCountdown } from '@/modules/schedule/composables/useSchoolHolidayCountdown';
import { daysUntilSchool } from '@/modules/schedule/utils/freeDays';
import { pickLine } from '@/modules/home/utils/greetings';
import {
  currentLessonOrGap,
  greetingSourceOf,
} from '@/modules/home/utils/moments';
import { taglineSchedule } from '@/modules/home/utils/taglines';
import type { HomeMomentKind } from '@/modules/home/types';
import type { useHomeMoment } from './useHomeMoment';
import { useLineKeys } from './useLineKeys';

/** Kept while the app is open, so coming back to home greets differently. */
let previousKey: string | null = null;

// Rendering the plural form with a marker as its count tells whether a
// tagline counts down to the holidays, whatever form vue-i18n stores the
// message in.
const HOLIDAY_MARKER = '\u0000';

/** Nothing counts down to the holidays or speaks of the schedule once they are here. */
const HOLIDAY_MOMENTS: ReadonlySet<HomeMomentKind> = new Set([
  'holidays',
  'holidays_start',
  'holidays_end',
]);

/**
 * A line that fits the moment, picked anew on every visit and whenever the
 * moment changes, but never while the member is reading. Empty while there is
 * nothing to say.
 */
export function useHomeGreeting(
  {
    moment,
    facts,
    greetingGroups,
    exam,
    visitId,
  }: ReturnType<typeof useHomeMoment>,
  schedule: ReturnType<typeof useSchedule>,
) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const keysOf = useLineKeys();
  const { daysToHolidays } = useSchoolHolidayCountdown();

  const week = computed(() => {
    const index = schedule.todayWeek.value;
    if (
      !schedule.substitutionsLoadedFor(index) ||
      schedule.holidaysFailedFor(index)
    ) {
      return null;
    }
    return taglineSchedule(
      schedule.scheduleOfWeek(index).effectiveLessons,
      (day) => schedule.timesOf(day, index),
      facts.value.now,
    );
  });

  /** During holidays or right before them, the days until there is school again. */
  const daysToSchool = computed(() => {
    const { today, freeDays, freeDaysFromTomorrow } = facts.value;
    const free = freeDays ?? freeDaysFromTomorrow;
    return free && daysUntilSchool(free, today.date);
  });

  const countsDownToHolidays = (key: string) =>
    t(key, { count: HOLIDAY_MARKER }, 2).includes(HOLIDAY_MARKER);

  function taglineKeys(kind: HomeMomentKind): string[] {
    const isHolidays = HOLIDAY_MOMENTS.has(kind);
    const keys = keysOf('home.taglines').filter(
      (key) =>
        (daysToHolidays.value !== null && !isHolidays) ||
        !countsDownToHolidays(key),
    );
    if (isHolidays) return keys;
    if (week.value?.longestDay) keys.push('home.taglines_longest_day');
    if (week.value?.earlyHour) keys.push('home.taglines_early_start');
    return keys;
  }

  const selectedKey = ref<string | null>(null);
  const occasion = computed(
    () =>
      moment.value &&
      [visitId.value, moment.value.kind, ...greetingGroups.value].join(),
  );

  watch(
    occasion,
    (current) => {
      if (!current || !moment.value) return;
      const { kind } = moment.value;
      const source = greetingSourceOf(kind);
      if (!source) {
        selectedKey.value = null;
        return;
      }
      const groups =
        source === 'taglines'
          ? [taglineKeys(kind)]
          : greetingGroups.value.map((group) =>
              keysOf(`home.greetings.${group}`),
            );
      selectedKey.value = pickLine(groups, previousKey);
      previousKey = selectedKey.value;
    },
    { immediate: true },
  );

  const greeting = computed(() => {
    const key = selectedKey.value;
    if (key === null) return '';
    if (key === 'home.taglines_longest_day') {
      const day = week.value?.longestDay;
      return day ? t(key, { day: schedule.formatDayName(day, 'long') }) : '';
    }
    if (key === 'home.taglines_early_start') {
      const hour = week.value?.earlyHour;
      return hour ? t(key, { hour }) : '';
    }
    if (key.startsWith('home.taglines')) {
      return t(key, daysToHolidays.value ?? 0);
    }
    const { today, now } = facts.value;
    const current = currentLessonOrGap(today, now);
    return t(
      key,
      {
        time: current ? formatTimeOfDay(current.end) : '',
        subject: exam.value ? subjectLabel(exam.value.subjectName, t, te) : '',
      },
      daysToSchool.value ?? 0,
    );
  });

  return { greeting, daysToSchool };
}
