import type {
  RouteLocationNamedRaw,
  RouteLocationNormalized,
} from 'vue-router';
import { isLinkToken } from '@/common/utils/linkToken';
import { noteRoute } from '@/modules/notes/utils/routes';
import type { ShareTarget } from '@/modules/shares/types';
import { taskRoute } from '@/modules/tasks/utils/routes';

/** Where members open what was shared. */
export function contentRoute(
  groupId: string,
  { kind, id }: ShareTarget,
): RouteLocationNamedRaw {
  return kind === 'task' ? taskRoute(groupId, id) : noteRoute(groupId, id);
}

/**
 * A link that opens the task or note for members, like the one in their
 * address bar, and shows it to everyone else.
 */
export function shareRoute(
  groupId: string,
  target: ShareTarget,
  token: string,
): RouteLocationNamedRaw {
  return { ...contentRoute(groupId, target), query: { share: token } };
}

/** What a share link leads to, once followed. */
export interface FollowedShare {
  groupId: string;
  target: ShareTarget;
  token: string;
}

/** The share link a navigation follows, or `null` if it is any other. */
export function followedShare({
  name,
  params,
  query,
}: Pick<
  RouteLocationNormalized,
  'name' | 'params' | 'query'
>): FollowedShare | null {
  const { groupId, taskId, noteId } = params;
  const target: ShareTarget | null =
    name === 'group-task' && typeof taskId === 'string'
      ? { kind: 'task', id: taskId }
      : name === 'group-note' && typeof noteId === 'string'
        ? { kind: 'note', id: noteId }
        : null;
  if (!target || typeof groupId !== 'string' || !isLinkToken(query.share)) {
    return null;
  }
  return { groupId, target, token: query.share };
}

/**
 * The page that shows what was shared to people outside the group. It stands
 * at the link's own address, so the same address opens the task or note
 * itself as soon as they sign in as a member or join.
 */
export function sharePageRoute({
  groupId,
  target,
  token,
}: FollowedShare): RouteLocationNamedRaw {
  return {
    name: 'share',
    params: {
      sharedGroupId: groupId,
      section: target.kind === 'task' ? 'tasks' : 'notes',
      contentId: target.id,
    },
    query: { share: token },
  };
}
