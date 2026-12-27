import type {
  RouteLocationNamedRaw,
  RouteLocationNormalizedLoaded,
  RouteRecordName,
} from 'vue-router';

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

export function groupSubjectRoute(
  groupId: string,
  subjectId: string,
): RouteLocationNamedRaw {
  return {
    name: 'group-admin',
    params: { groupId, tab: 'subjects', subTab: subjectId },
  };
}

/** The pages of the schedule's settings, named by the route's `subTab`. */
export type ScheduleSettingsPage =
  'lessons' | 'setup' | 'changes' | 'days-off' | 'calendar';

export function groupScheduleSettingsRoute(
  groupId: string,
  page: ScheduleSettingsPage,
): RouteLocationNamedRaw {
  return {
    name: 'group-admin',
    params: { groupId, tab: 'schedule', subTab: page },
  };
}

/**
 * The guided setup of a group without a schedule. Right after the group was
 * `created`, it can be skipped.
 */
export function groupScheduleSetupRoute(
  groupId: string,
  { created = false } = {},
): RouteLocationNamedRaw {
  return {
    name: 'group-schedule-setup',
    params: { groupId },
    query: created ? { created: 'true' } : {},
  };
}

/**
 * Where switching to another group leads. A group page opens the same page of
 * the other group, so a settings tab keeps its tab. A page inside a
 * navigation entry, such as an opened task, opens that entry's page instead:
 * its own ids belong to the group it came from.
 */
export function groupSwitchRoute(
  current: Pick<RouteLocationNormalizedLoaded, 'name' | 'params' | 'meta'>,
  groupId: string,
  fallback: RouteRecordName,
): RouteLocationNamedRaw {
  if (typeof current.params.groupId !== 'string' || !current.name) {
    return { name: fallback, params: { groupId } };
  }
  if (current.meta.navItem) {
    return { name: current.meta.navItem, params: { groupId } };
  }
  return { name: current.name, params: { ...current.params, groupId } };
}
