import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { RegionHolidayDto, SaveDayOffDto } from '@/api/schema';
import { useKeyedSync } from '@/common/composables/useKeyedSync';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useToast } from '@/common/composables/useToast';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { DayOff } from '@/modules/schedule/types';
import { takesSchool } from '@/modules/schedule/utils/holidays';
import {
  daysOffQuery,
  scheduleKeys,
} from '@/modules/schedule/utils/scheduleQueries';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useScheduleDisplay } from './useScheduleDisplay';

const SAVE_DELAY_MS = 300;

/** What the server tells a region's holidays apart by. */
const holidayKeyOf = ({ kind, startDate, endDate }: RegionHolidayDto) =>
  `${kind}/${startDate}/${endDate}`;

/** The group's days off, as they are added and its region's holidays turned on and off. */
export function useScheduleDaysOff() {
  const { t } = useI18n();
  const toast = useToast();
  const groupId = useGroupPageId();
  const queryClient = useQueryClient();
  const confirmModal = useConfirmModal();
  const { days: schoolDays } = useScheduleDisplay();

  const query = useQuery(daysOffQuery(groupId));
  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('schedule.errors.load_days_off')),
  );

  const reloadSchedule = () =>
    queryClient.invalidateQueries({ queryKey: scheduleKeys.all(groupId) });

  const save = useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: SaveDayOffDto }) => {
      if (id) {
        await unwrap(
          api.PUT('/groups/{group_id}/admin/schedule/days-off/{id}', {
            params: { path: { group_id: groupId, id } },
            body,
          }),
        );
        return;
      }
      await unwrap(
        api.POST('/groups/{group_id}/admin/schedule/days-off', {
          params: { path: { group_id: groupId } },
          body,
        }),
      );
    },
    onSuccess: reloadSchedule,
  });

  const removal = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/groups/{group_id}/admin/schedule/days-off/{id}', {
          params: { path: { group_id: groupId, id } },
        }),
      ),
    onSuccess: reloadSchedule,
  });

  const setHoliday = useMutation({
    mutationFn: ({
      holiday: { kind, startDate, endDate },
      applies,
    }: {
      holiday: RegionHolidayDto;
      applies: boolean;
    }) =>
      unwrap(
        api.PUT('/groups/{group_id}/admin/schedule/holidays', {
          params: { path: { group_id: groupId } },
          body: { kind, startDate, endDate, applies },
        }),
      ),
    onSuccess: reloadSchedule,
  });

  const holidaySync = useKeyedSync<RegionHolidayDto, boolean>({
    keyOf: holidayKeyOf,
    send: (holiday, applies) => setHoliday.mutateAsync({ holiday, applies }),
    delay: SAVE_DELAY_MS,
    onFailed: (_, __, error) =>
      toast.error(apiErrorMessage(error, t('schedule.errors.change_holiday'))),
  });

  /** Only those that take school: turning any other on or off changes nothing. */
  const holidays = computed(() =>
    (query.data.value?.holidays ?? [])
      .filter((holiday) => takesSchool(holiday, schoolDays.value))
      .map((holiday) => ({
        ...holiday,
        key: holidayKeyOf(holiday),
        applies:
          holidaySync.pendingValue(holidayKeyOf(holiday)) ?? holiday.applies,
      })),
  );

  const toggleHoliday = (holiday: RegionHolidayDto) =>
    void holidaySync.set(holiday, !holiday.applies, holiday.applies);

  /** Whether it was saved, as a new day off without an id; a failure is reported. */
  async function saveDayOff(
    body: SaveDayOffDto,
    id?: string,
  ): Promise<boolean> {
    try {
      await save.mutateAsync({ id, body });
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t('schedule.errors.save_day_off')));
      return false;
    }
  }

  /** Whether it was confirmed and deleted; a failure is reported. */
  async function deleteDayOff(id: string): Promise<boolean> {
    const isConfirmed = await confirmModal.ask({
      title: t('schedule.days_off.confirm_delete.title'),
      content: t('schedule.days_off.confirm_delete.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return false;
    try {
      await removal.mutateAsync(id);
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, t('schedule.errors.delete_day_off')));
      return false;
    }
  }

  return {
    added: computed<DayOff[]>(() => query.data.value?.added ?? []),
    holidays,
    loading: query.isPending,
    loadFailed: query.isLoadingError,
    reload: () => void query.refetch(),
    saving: save.isPending,
    saveDayOff,
    deleteDayOff,
    toggleHoliday,
  };
}
