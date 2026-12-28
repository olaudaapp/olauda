import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { nullIfNotFound } from '@/api/errors';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/**
 * What the member may stop sharing lives with the group. What a link shows is
 * kept by its token: whoever opens it may not belong to the group, so it
 * can't live below the group's topics.
 */
export const shareKeys = {
  endable: (groupId: string) => groupKeys.topic(groupId, 'shares'),
  shown: (token: string) => ['shares', token] as const,
};

export const endableSharesQuery = (groupId: string) =>
  queryOptions({
    queryKey: shareKeys.endable(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/shares', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

/** What a share link shows, or `null` once it no longer opens. */
export const shareQuery = (token: string) =>
  queryOptions({
    queryKey: shareKeys.shown(token),
    queryFn: ({ signal }) =>
      nullIfNotFound(
        unwrap(
          api.GET('/shares/{token}', { params: { path: { token } }, signal }),
        ),
      ),
  });
