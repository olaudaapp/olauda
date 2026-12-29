import { useI18n } from 'vue-i18n';
import { daysBetween, parseIsoDate } from '@/common/utils/isoDate';

/** Names a day by how far off it is: "today", "tomorrow", "in 3 days". */
export function useRelativeDay() {
  const { locale } = useI18n();

  /** Both as YYYY-MM-DD. */
  function formatRelativeDay(date: string, today: string): string {
    const daysAhead = daysBetween(parseIsoDate(today), parseIsoDate(date));
    return new Intl.RelativeTimeFormat(locale.value, {
      numeric: 'auto',
    }).format(daysAhead, 'day');
  }

  return { formatRelativeDay };
}
