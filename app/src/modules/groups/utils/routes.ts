import type { RouteLocationNamedRaw } from 'vue-router';

export function groupMembersRoute(groupId: string): RouteLocationNamedRaw {
  return { name: 'group-admin', params: { groupId, tab: 'members' } };
}

export function groupMemberRoute(
  groupId: string,
  userId: string,
): RouteLocationNamedRaw {
  return {
    name: 'group-admin',
    params: { groupId, tab: 'members', subTab: userId },
  };
}
