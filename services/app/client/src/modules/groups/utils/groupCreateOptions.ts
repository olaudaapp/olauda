import type { PermissionKey } from '@/modules/groups/types';

export type GroupCreateOption =
  'task' | 'note' | 'upload-files' | 'announcement';

export function groupCreateOptions(
  permissions: readonly PermissionKey[],
): GroupCreateOption[] {
  const options: GroupCreateOption[] = [];
  if (permissions.includes('create_items')) options.push('task');
  if (permissions.includes('create_notes')) options.push('note');
  if (options.length) options.push('upload-files');
  if (permissions.includes('manage_announcements'))
    options.push('announcement');
  return options;
}
