import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { AB_WEEKS } from '@/modules/schedule/utils/abWeeks';

/** The choices for whether a week is an A or a B week. */
export function useAbWeekOptions() {
  const { t } = useI18n();

  return computed(() =>
    AB_WEEKS.map((week) => ({
      value: week,
      label: t(`schedule.ab_weeks.options.${week}`),
    })),
  );
}
