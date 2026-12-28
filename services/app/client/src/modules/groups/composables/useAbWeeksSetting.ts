import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useKeyedSync } from '@/common/composables/useKeyedSync';
import { useToast } from '@/common/composables/useToast';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import type { AbWeeks } from '@/modules/schedule/types';
import { useGroupPageId } from './useGroupPageId';
import { useGroupScheduleAdmin } from './useGroupScheduleAdmin';

/** Long enough to correct several weeks in one go. */
const SAVE_DELAY_MS = 800;

/**
 * The group's A and B weeks, saved right after they change. Turned on, they
 * are saved once it is known which one a week is.
 */
export function useAbWeeksSetting() {
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const groupId = useGroupPageId();
  const {
    abWeeks: saved,
    lessonsLoaded: loaded,
    lessonsLoadFailed: loadFailed,
    loadLessons: reload,
  } = useGroupScheduleAdmin();

  const save = useMutation({
    mutationFn: (abWeeks: AbWeeks | null) =>
      unwrap(
        api.PUT('/groups/{group_id}/admin/schedule/ab-weeks', {
          params: { path: { group_id: groupId } },
          body: { abWeeks: abWeeks && [...abWeeks] },
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(groupId, 'schedule'),
      }),
  });

  const sync = useKeyedSync<string, AbWeeks | null>({
    keyOf: (id) => id,
    send: (_, abWeeks) => save.mutateAsync(abWeeks),
    delay: SAVE_DELAY_MS,
    onFailed: (_, __, error) =>
      toast.error(apiErrorMessage(error, t('schedule.errors.save_ab_weeks'))),
  });

  const isAsking = ref(false);

  const abWeeks = computed<AbWeeks | null>({
    get: () => {
      if (isAsking.value) return [];
      const pending = sync.pendingValue(groupId);
      return pending === undefined ? saved.value : pending;
    },
    set: (changed) => {
      isAsking.value = changed?.length === 0;
      if (!isAsking.value) void sync.set(groupId, changed, saved.value);
    },
  });

  return { abWeeks, loaded, loadFailed, reload };
}
