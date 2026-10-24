import type { RouteLocationNamedRaw } from 'vue-router';
import type { PushTarget } from '@/api/schema';
import { isUuid } from '@/common/utils/uuid';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * What a tapped notification names, if the app can open it. The API wrote
 * it, but it reaches the app through native code, so it is checked first.
 */
export function readTarget(value: unknown): PushTarget | null {
  if (typeof value !== 'object' || value === null) return null;
  const target = value as Record<string, unknown>;
  if (!isUuid(target.groupId)) return null;

  if (target.kind === 'announcement') {
    return { kind: 'announcement', groupId: target.groupId };
  }
  if (
    target.kind === 'scheduleChange' &&
    typeof target.date === 'string' &&
    ISO_DATE.test(target.date)
  ) {
    return {
      kind: 'scheduleChange',
      groupId: target.groupId,
      date: target.date,
    };
  }
  return null;
}

/**
 * Where a notification leads: the group's schedule on the day the lesson
 * now takes place, or the group, whose announcements then open.
 */
export function targetRoute(target: PushTarget): RouteLocationNamedRaw {
  switch (target.kind) {
    case 'announcement':
      return { name: 'group-dashboard', params: { groupId: target.groupId } };
    case 'scheduleChange':
      return {
        name: 'group-schedule',
        params: { groupId: target.groupId },
        query: { date: target.date },
      };
  }
}
