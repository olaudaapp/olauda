import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { eventStreamUrl } from '@/api/eventStream';
import { useLinkUpdates } from '@/common/composables/useLinkUpdates';
import {
  inviteKeys,
  invitePreviewQuery,
} from '@/modules/groups/utils/groupQueries';

/**
 * What the invite link `token` leads to, kept current while it is open: the
 * preview follows its group, and the link shows as no longer working the
 * moment it is revoked, used or expires.
 */
export function useInvitePreview(token: MaybeRefOrGetter<string>) {
  const query = useQuery(computed(() => invitePreviewQuery(toValue(token))));

  useLinkUpdates(
    () => inviteKeys.preview(toValue(token)),
    () =>
      query.data.value === null
        ? null
        : eventStreamUrl('/invites/{token}/events', { token: toValue(token) }),
  );

  return query;
}
