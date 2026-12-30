import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type {
  SuggestedChanges,
  SuggestedLessonChange,
} from '@/modules/schedule/types';
import { scheduleKeys } from '@/modules/schedule/utils/scheduleQueries';

interface Entry {
  groupId: string;
  changes: SuggestedChanges;
}

/** Enters suggested changes in the schedule of any of the user's groups. */
export function useSuggestedChangeEntry() {
  const queryClient = useQueryClient();
  /** What went through before another one failed is not sent again. */
  const entered = new WeakSet<object>();

  const saveLesson = (
    group_id: string,
    { change, currentChangeId }: SuggestedLessonChange,
  ): Promise<unknown> | undefined => {
    if (change) {
      return unwrap(
        api.PUT('/groups/{group_id}/admin/schedule/subs', {
          params: { path: { group_id } },
          body: change,
        }),
      );
    }
    return currentChangeId
      ? unwrap(
          api.DELETE('/groups/{group_id}/admin/schedule/subs/{id}', {
            params: { path: { group_id, id: currentChangeId } },
          }),
        )
      : undefined;
  };

  return useMutation({
    mutationFn: async ({ groupId: group_id, changes }: Entry) => {
      const params = { path: { group_id } };
      const steps = [
        ...changes.lessons.map((change) => ({
          change,
          send: () => saveLesson(group_id, change),
        })),
        ...changes.daysOff.map((body) => ({
          change: body,
          send: () =>
            unwrap(
              api.POST('/groups/{group_id}/admin/schedule/days-off', {
                params,
                body,
              }),
            ),
        })),
        ...changes.shortDays.map((body) => ({
          change: body,
          send: () =>
            unwrap(
              api.POST('/groups/{group_id}/admin/schedule/short-days', {
                params,
                body,
              }),
            ),
        })),
      ];
      for (const { change, send } of steps) {
        if (entered.has(change)) continue;
        await send();
        entered.add(change);
      }
    },
    onSettled: (_, __, { groupId }) =>
      queryClient.invalidateQueries({ queryKey: scheduleKeys.all(groupId) }),
  });
}
