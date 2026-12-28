import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { eventStreamUrl } from '@/api/eventStream';
import { useLinkUpdates } from '@/common/composables/useLinkUpdates';
import { shareKeys, shareQuery } from '@/modules/shares/utils/shareQueries';

/**
 * What the share link `token` shows, kept current while it is open: it follows
 * every edit and ends the moment someone stops sharing.
 */
export function useShare(token: MaybeRefOrGetter<string>) {
  const query = useQuery(computed(() => shareQuery(toValue(token))));

  useLinkUpdates(
    () => shareKeys.shown(toValue(token)),
    () =>
      query.data.value === null
        ? null
        : eventStreamUrl('/shares/{token}/events', { token: toValue(token) }),
  );

  return query;
}
