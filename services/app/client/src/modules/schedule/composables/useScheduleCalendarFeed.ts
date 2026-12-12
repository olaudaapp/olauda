import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import {
  calendarFeedQuery,
  scheduleKeys,
} from '@/modules/schedule/utils/scheduleQueries';

/**
 * The member's calendar feed of the group's schedule: its link, loaded while
 * `active`, and creating, resetting and deleting it.
 */
export function useScheduleCalendarFeed(
  groupId: string,
  active: MaybeRefOrGetter<boolean>,
) {
  const queryClient = useQueryClient();
  const query = useQuery(
    computed(() => ({
      ...calendarFeedQuery(groupId),
      enabled: toValue(active),
    })),
  );

  const feedUrl = computed(() => query.data.value?.url ?? null);

  const renew = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT('/groups/{group_id}/schedule/calendar-feed', {
          params: { path: { group_id: groupId } },
        }),
      ),
    onSuccess: (feed) =>
      queryClient.setQueryData(scheduleKeys.calendarFeed(groupId), feed),
  });

  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE('/groups/{group_id}/schedule/calendar-feed', {
          params: { path: { group_id: groupId } },
        }),
      ),
    onSuccess: () =>
      queryClient.setQueryData(scheduleKeys.calendarFeed(groupId), {
        url: null,
      }),
  });

  return { query, feedUrl, renew, remove };
}
