import type { PermissionKey } from '@/modules/groups/types';

export type GroupCreateOption = 'task' | 'note' | 'announcement';

export function groupCreateOptions(
  permissions: readonly PermissionKey[],
): GroupCreateOption[] {
  const options: GroupCreateOption[] = [];
  if (permissions.includes('create_items')) options.push('task');
  if (permissions.includes('create_notes')) options.push('note');
  if (permissions.includes('manage_announcements'))
    options.push('announcement');
  return options;
}
