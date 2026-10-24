import { useRouter, type RouteRecordName } from 'vue-router';
import { groupSwitchRoute } from '@/modules/groups/utils/routes';

/**
 * Switching groups is plain navigation: the group lives in the URL. On a
 * group page the same page of the other group opens, elsewhere `fallback`.
 */
export function useOpenGroup() {
  const router = useRouter();

  function openGroupRoute(
    groupId: string,
    fallback: RouteRecordName = 'group-dashboard',
  ) {
    return groupSwitchRoute(router.currentRoute.value, groupId, fallback);
  }

  function openGroup(
    groupId: string,
    fallback: RouteRecordName = 'group-dashboard',
  ) {
    return router.push(openGroupRoute(groupId, fallback));
  }

  return { openGroup, openGroupRoute };
}
