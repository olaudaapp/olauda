import {
  useRouter,
  type RouteLocationNamedRaw,
  type RouteRecordName,
} from 'vue-router';
import { useGroups } from './useGroups';
import type { PermissionKey } from '@/modules/groups/types';

/**
 * Runs a group-bound action from anywhere in the app. Outside a group page it
 * targets the group this tab showed last; the action receives that group
 * explicitly and never relies on an ambient "current group". An action that
 * needs a `permission` falls back to the first group granting it.
 */
export function useGroupAction() {
  const router = useRouter();
  const { contextGroupId, userGroups, findGroup } = useGroups();

  function targetGroupId(
    permission?: PermissionKey | PermissionKey[],
    preferredGroupId = contextGroupId.value,
  ): string | null {
    if (!permission) return preferredGroupId;
    const grants = (groupId: string | null) =>
      !!findGroup(groupId)?.effectivePermissions.some((key) =>
        Array.isArray(permission)
          ? permission.includes(key)
          : key === permission,
      );
    if (grants(preferredGroupId)) return preferredGroupId;
    if (grants(contextGroupId.value)) return contextGroupId.value;
    return userGroups.value.find((group) => grants(group.id))?.id ?? null;
  }

  /**
   * Whether `withGroup` would reach a group that grants `permission`. Without
   * any group it leads to the group list instead, which is worth offering too.
   */
  const canStartAction = (permission: PermissionKey) =>
    userGroups.value.length === 0 || targetGroupId(permission) !== null;

  const withGroup = (
    action: (groupId: string) => void,
    permission?: PermissionKey | PermissionKey[],
    /** Goes ahead of the group on screen, such as the one a widget is set to. */
    preferredGroupId?: string,
  ) => {
    const groupId = targetGroupId(permission, preferredGroupId);
    if (groupId) {
      action(groupId);
    } else {
      void router.push({ name: 'groups' });
    }
  };

  /** Where `withGroup` leads a navigation to the group page `name`, for links. */
  const groupPageRoute = (name: RouteRecordName): RouteLocationNamedRaw => {
    const groupId = targetGroupId();
    return groupId ? { name, params: { groupId } } : { name: 'groups' };
  };

  return { withGroup, canStartAction, groupPageRoute };
}
