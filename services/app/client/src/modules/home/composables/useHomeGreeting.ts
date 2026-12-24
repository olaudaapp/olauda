import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatTimeOfDay } from '@/common/utils/timeOfDay';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { useSchoolHolidayCountdown } from '@/modules/schedule/composables/useSchoolHolidayCountdown';
import { daysUntilSchool } from '@/modules/schedule/utils/freeDays';
import { pickGreeting } from '@/modules/home/utils/greetings';
import {
  currentLessonOrGap,
  mixesInTaglines,
} from '@/modules/home/utils/moments';
import { taglineSchedule } from '@/modules/home/utils/taglines';
import type { useHomeMoment } from './useHomeMoment';

/** Kept while the app is open, so coming back to home greets differently. */
let previousKey: string | null = null;

// Rendering the plural form with a marker as its count tells whether a
// tagline counts down to the holidays, whatever form vue-i18n stores the
// message in.
const HOLIDAY_MARKER = '\u0000';

/**
 * A line that fits the moment, picked anew on every visit and whenever the
 * moment changes, but never while the member is reading.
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
      schedule.scheduleConfig.value,
      facts.value.now,
    );
  });

  /** During holidays or right before them, the days until there is school again. */
  const daysToSchool = computed(() => {
    const { today, freeDays, freeDaysFromTomorrow } = facts.value;
    const free = freeDays ?? freeDaysFromTomorrow;
    return free && daysUntilSchool(free, today.date);
  });

  const keysOf = (key: string) =>
    Array.from({ length: i18n.tm(key)?.length ?? 0 }, (_, i) => `${key}.${i}`);

  const countsDownToHolidays = (key: string) =>
    t(key, { count: HOLIDAY_MARKER }, 2).includes(HOLIDAY_MARKER);

  function taglineKeys(): string[] {
    const keys = keysOf('home.taglines').filter(
      (key) => daysToHolidays.value !== null || !countsDownToHolidays(key),
    );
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
      const groups = greetingGroups.value.map((group) =>
        keysOf(`home.greetings.${group}`),
      );
      if (mixesInTaglines(moment.value.kind, greetingGroups.value)) {
        groups.push(taglineKeys());
      }
      selectedKey.value = pickGreeting(groups, previousKey);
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
