import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { eventStreamUrl } from '@/api/eventStream';
import { useLinkUpdates } from '@/common/composables/useLinkUpdates';
import {
  joinRequestKeys,
  joinRequestQuery,
} from '@/modules/groups/utils/groupQueries';

/**
 * What became of the request to join behind `token`, or of none at all, kept
 * current while the page is open: whoever asked sees it as soon as a member
 * allowed them to join.
 */
export function useJoinRequest(token: MaybeRefOrGetter<string | null>) {
  const query = useQuery(
    computed(() => {
      const asked = toValue(token);
      return { ...joinRequestQuery(asked ?? ''), enabled: asked !== null };
    }),
  );

  useLinkUpdates(
    () => joinRequestKeys.detail(toValue(token) ?? ''),
    () => {
      const asked = toValue(token);
      return asked === null || query.data.value === null
        ? null
        : eventStreamUrl('/join-requests/{token}/events', { token: asked });
    },
  );

  return query;
}
