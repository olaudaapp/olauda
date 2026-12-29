import type { PermissionKey, UserGroup } from '@/modules/groups/types';

/** Whether the user has the permission in a group, or one of several. */
export const grantsAny = (
  { effectivePermissions }: Pick<UserGroup, 'effectivePermissions'>,
  wanted: PermissionKey | readonly PermissionKey[],
): boolean =>
  typeof wanted === 'string'
    ? effectivePermissions.includes(wanted)
    : wanted.some((permission) => effectivePermissions.includes(permission));
