import type { FileDraftKind } from '@/api/schema';
import type { PermissionKey } from '@/modules/groups/types';

export function draftChoices(
  permissions: readonly PermissionKey[],
): FileDraftKind[] {
  const choices: FileDraftKind[] = [];
  if (permissions.includes('create_items')) choices.push('assignment', 'exam');
  if (permissions.includes('create_notes')) choices.push('note');
  return choices;
}
