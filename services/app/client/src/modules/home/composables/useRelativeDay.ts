import { useI18n } from 'vue-i18n';
import { parseIsoDate } from '@/modules/schedule/utils/weekday';

const MS_PER_DAY = 86_400_000;

/** Names a day by how far off it is: "today", "tomorrow", "in 3 days". */
export function useRelativeDay() {
  const { locale } = useI18n();

  /** Both as YYYY-MM-DD. */
  function formatRelativeDay(date: string, today: string): string {
    // Rounded, as a daylight saving shift makes one day an hour short or long.
    const daysAhead = Math.round(
      (parseIsoDate(date).getTime() - parseIsoDate(today).getTime()) /
        MS_PER_DAY,
    );
    return new Intl.RelativeTimeFormat(locale.value, {
      numeric: 'auto',
    }).format(daysAhead, 'day');
  }

  return { formatRelativeDay };
}
