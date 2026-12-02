import { queryOptions, type InvalidateQueryFilters } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/** What the overview suggests in a group sits below its `suggestions` topic. */
export const suggestionKeys = {
  all: (groupId: string) => groupKeys.topic(groupId, 'suggestions'),
  current: (groupId: string) =>
    [...suggestionKeys.all(groupId), 'current'] as const,
};

/** Every group's suggestions, which forgetting what they learned changes at once. */
export const everyGroupsSuggestions: InvalidateQueryFilters = {
  predicate: ({ queryKey: [root, , topic] }) =>
    root === groupKeys.all[0] && topic === 'suggestions',
};

export const suggestionsQuery = (groupId: string) =>
  queryOptions({
    queryKey: suggestionKeys.current(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/suggestions', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });
