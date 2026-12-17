import type {
  RouteLocationNamedRaw,
  RouteLocationNormalizedLoaded,
} from 'vue-router';
import { groupSwitchRoute } from '@/modules/groups/utils/routes';

/**
 * Where a tapped notification leads, as the API seals it (`push::delivery::Target`).
 * `group` comes from the shortcut Android keeps for a group's notifications
 * (`PushService.fromGroup`), which a launcher may list.
 */
export type PushTarget =
  | { view: 'announcement'; group: string; announcement: string }
  | { view: 'schedule'; group: string }
  | { view: 'group'; group: string };

/** Anything else, such as a view a newer API added, opens nothing. */
export function parsePushTarget(
  data: Partial<Record<string, string>>,
): PushTarget | null {
  const { view, group, announcement } = data;
  if (!group) return null;
  if (view === 'announcement' && announcement) {
    return { view, group, announcement };
  }
  if (view === 'schedule' || view === 'group') return { view, group };
  return null;
}

/**
 * The page a target opens, or null to stay on the current one. Announcements
 * are listed over every page of their group, so only another group means
 * leaving the page, the way switching groups does; so does opening a group.
 */
export function pushTargetRoute(
  target: PushTarget,
  current: Pick<RouteLocationNormalizedLoaded, 'name' | 'params' | 'meta'>,
): RouteLocationNamedRaw | null {
  const groupId = target.group;
  if (target.view === 'schedule') {
    return { name: 'group-schedule', params: { groupId } };
  }
  if (current.params.groupId === groupId) return null;
  return groupSwitchRoute(current, groupId, 'group-home');
}
