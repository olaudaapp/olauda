import type { QueryClient } from '@tanstack/vue-query';
import type { GroupTopic } from '@/api/schema';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/** The views of a group the server filters by the member's courses. */
const PERSONALIZED_TOPICS: readonly GroupTopic[] = [
  'tasks',
  'schedule',
  'notes',
  'suggestions',
];

/** Reloads a group's views after its courses or course filter changed. */
export async function invalidatePersonalizedViews(
  queryClient: QueryClient,
  groupId: string,
): Promise<void> {
  await Promise.all(
    PERSONALIZED_TOPICS.map((topic) =>
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(groupId, topic),
      }),
    ),
  );
}
