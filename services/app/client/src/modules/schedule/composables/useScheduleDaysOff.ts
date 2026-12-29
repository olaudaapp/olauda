import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import type { RegionHolidayDto } from '@/api/schema';
import { useKeyedSync } from '@/common/composables/useKeyedSync';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { AddedDays } from '@/modules/schedule/types';
import { takesSchool } from '@/modules/schedule/utils/holidays';
import {
  daysOffQuery,
  scheduleKeys,
  wholeScheduleQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { timetablesBetween } from '@/modules/schedule/utils/timetables';
import { isoDate } from '@/modules/schedule/utils/weekday';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useScheduleDisplay } from './useScheduleDisplay';

const SAVE_DELAY_MS = 300;

/** What the server tells a region's holidays apart by. */
const holidayKeyOf = ({ kind, startDate, endDate }: RegionHolidayDto) =>
  `${kind}/${startDate}/${endDate}`;

/**
 * The group's days off and its short days, as they are added, and its region's
 * holidays turned on and off.
 */
export function useScheduleDaysOff() {
  const { t } = useI18n();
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

  const pathOf = { off: 'days-off', short: 'short-days' } as const;

  const save = useMutation({
    mutationFn: async ({
      id,
      days: { kind, ...body },
    }: {
      id?: string;
      days: AddedDays;
    }) => {
      if (id) {
        await unwrap(
          api.PUT(`/groups/{group_id}/admin/schedule/${pathOf[kind]}/{id}`, {
            params: { path: { group_id: groupId, id } },
            body,
          }),
        );
        return;
      }
      await unwrap(
        api.POST(`/groups/{group_id}/admin/schedule/${pathOf[kind]}`, {
          params: { path: { group_id: groupId } },
          body,
        }),
      );
    },
    onSuccess: reloadSchedule,
  });

  const removal = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: AddedDays['kind'] }) =>
      unwrap(
        api.DELETE(`/groups/{group_id}/admin/schedule/${pathOf[kind]}/{id}`, {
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
      toastError(error, t('schedule.errors.change_holiday')),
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

  const isShort = ({ kind }: Pick<AddedDays, 'kind'>) => kind === 'short';

  /** Whether they were saved, as new ones without an id; a failure is reported. */
  async function saveDays(days: AddedDays, id?: string): Promise<boolean> {
    try {
      await save.mutateAsync({ id, days });
      return true;
    } catch (error) {
      toastError(
        error,
        isShort(days)
          ? t('schedule.errors.save_short_days')
          : t('schedule.errors.save_day_off'),
      );
      return false;
    }
  }

  /** Whether it was confirmed and they were deleted; a failure is reported. */
  async function deleteDays(days: AddedDays & { id: string }) {
    const isConfirmed = await confirmModal.ask({
      title: isShort(days)
        ? t('schedule.short_days.confirm_delete.title')
        : t('schedule.days_off.confirm_delete.title'),
      content: isShort(days)
        ? t('schedule.short_days.confirm_delete.description')
        : t('schedule.days_off.confirm_delete.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return false;
    try {
      await removal.mutateAsync(days);
      return true;
    } catch (error) {
      toastError(
        error,
        isShort(days)
          ? t('schedule.errors.delete_short_days')
          : t('schedule.errors.delete_day_off'),
      );
      return false;
    }
  }

  const today = isoDate(new Date());
  const schedule = useQuery(wholeScheduleQuery(groupId));

  /** From today on, in order; short days only while the group has such times. */
  const added = computed<(AddedDays & { id: string })[]>(() => {
    const known = schedule.data.value;
    const daysOff = (query.data.value?.added ?? []).map((dayOff) => ({
      kind: 'off' as const,
      ...dayOff,
    }));
    const shortDays = (known?.shortDays ?? [])
      .filter(
        ({ startDate, endDate }) =>
          endDate >= today &&
          !!known &&
          timetablesBetween(
            known,
            startDate > today ? startDate : today,
            endDate,
          ).some(({ config }) => config.shortDay),
      )
      .map((days) => ({ kind: 'short' as const, ...days }));
    return [...daysOff, ...shortDays].sort((a, b) =>
      a.startDate.localeCompare(b.startDate),
    );
  });

  return {
    added,
    schedule: schedule.data,
    holidays,
    loading: query.isPending,
    loadFailed: query.isLoadingError,
    reload: () => void query.refetch(),
    saving: save.isPending,
    saveDays,
    deleteDays,
    toggleHoliday,
  };
}
