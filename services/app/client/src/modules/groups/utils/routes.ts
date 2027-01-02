import type {
  RouteLocationNamedRaw,
  RouteLocationNormalized,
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

/**
 * Says that a page is only for the group's members. Its address stays, so
 * reloading opens the page once the visitor has joined.
 */
export function membersOnlyRoute({
  path,
  query,
  hash,
}: Pick<
  RouteLocationNormalized,
  'path' | 'query' | 'hash'
>): RouteLocationNamedRaw {
  return {
    name: 'group-members-only',
    params: { path: path.slice(1).split('/').map(decodeURIComponent) },
    query,
    hash,
  };
}

/** The pages of the schedule's settings, named by the route's `subTab`. */
export type ScheduleSettingsPage =
  'lessons' | 'setup' | 'ab-weeks' | 'changes' | 'days-off' | 'calendar';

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
 * its own ids belong to the group it came from. The course setup is no page to
 * stay on, as the other group asks for it by itself.
 */
export function groupSwitchRoute(
  current: Pick<RouteLocationNormalizedLoaded, 'name' | 'params' | 'meta'>,
  groupId: string,
  fallback: RouteRecordName,
): RouteLocationNamedRaw {
  if (
    typeof current.params.groupId !== 'string' ||
    !current.name ||
    current.name === 'group-course-setup'
  ) {
    return { name: fallback, params: { groupId } };
  }
  if (current.meta.navItem) {
    return { name: current.meta.navItem, params: { groupId } };
  }
  return { name: current.name, params: { ...current.params, groupId } };
}
