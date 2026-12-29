import { useRouter } from 'vue-router';
import { groupSwitchRoute } from '@/modules/groups/utils/routes';

/**
 * Switching groups is plain navigation: the group lives in the URL. On a
 * group page the same page of the other group opens, elsewhere its home page.
 */
export function useOpenGroup() {
  const router = useRouter();

  const openGroup = (groupId: string) =>
    router.push(
      groupSwitchRoute(router.currentRoute.value, groupId, 'group-home'),
    );

  return { openGroup };
}
