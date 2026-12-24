import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import { useKeyedSync } from '@/common/composables/useKeyedSync';
import { useToast } from '@/common/composables/useToast';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useGroupGeneralSettings } from './useGroupGeneralSettings';
import { useGroupPageId } from './useGroupPageId';

/** Long enough to turn several days on or off in one go. */
const SAVE_DELAY_MS = 500;

/** The weekdays the group has school on, saved right after they change. */
export function useSchoolDaysSetting() {
  const { t } = useI18n();
  const toast = useToast();
  const groupId = useGroupPageId();
  const { days: savedDays } = useScheduleDisplay();
  const { saveSchoolDays } = useGroupGeneralSettings();

  const sync = useKeyedSync<string, readonly number[]>({
    keyOf: (id) => id,
    send: (_, days) => saveSchoolDays([...days]),
    delay: SAVE_DELAY_MS,
    onFailed: (_, __, error) =>
      toast.error(apiErrorMessage(error, t('groups.errors.save_school_days'))),
  });

  const schoolDays = computed<readonly number[]>({
    get: () => sync.pendingValue(groupId) ?? savedDays.value,
    set: (days) => void sync.set(groupId, days, savedDays.value),
  });

  return { schoolDays };
}
