import type { InvalidateQueryFilters } from '@tanstack/vue-query';
import type {
  AccountTopic,
  AdminTopic,
  AdminUserTopic,
  Event as LiveEvent,
  GroupTopic,
  PlatformTopic,
} from '@/api/schema';
import { accountKeys } from '@/modules/account/utils/accountQueries';
import { adminKeys } from '@/modules/admin/utils/adminQueries';
import { announcementKeys } from '@/modules/announcements/utils/announcementQueries';
import {
  accessStatusKey,
  sessionKey,
} from '@/modules/auth/utils/sessionQueries';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import { taskKeys } from '@/modules/tasks/utils/taskQueries';

/** Other topics of the same group whose views show what the topic holds. */
const SHOWN_IN: Record<GroupTopic, readonly GroupTopic[]> = {
  // Added homework answers what suggestions ask about its lesson.
  tasks: ['suggestions'],
  // Notes name the lesson they were taken in, which can leave the schedule.
  notes: [],
  announcements: [],
  // Suggestions ask about the lessons the member had.
  schedule: ['notes', 'suggestions'],
  subjects: ['schedule', 'tasks', 'notes', 'suggestions'],
  // Muted members are asked nothing. Only members' completions count, and
  // only a group large enough is told. Moderators end everyone's shares.
  members: ['suggestions', 'taskCompletions', 'shares'],
  // The member list says what the viewer may do to each member, and
  // permissions decide whose shares they may end.
  settings: ['members', 'shares'],
  taskMarks: ['tasks'],
  taskCompletions: [],
  courses: ['schedule', 'tasks', 'notes', 'suggestions'],
  suggestions: [],
  calendarFeed: [],
  shares: [],
};

/**
 * Topics the session's summary of each group includes: role and mute, name
 * and permissions, and whether the member still has to pick courses.
 */
const IN_SESSION: ReadonlySet<GroupTopic> = new Set([
  'members',
  'settings',
  'subjects',
  'courses',
]);

function groupInvalidations(
  groupId: string,
  topic: GroupTopic,
): InvalidateQueryFilters[] {
  const filters: InvalidateQueryFilters[] = [topic, ...SHOWN_IN[topic]].map(
    (shown) => ({ queryKey: groupKeys.topic(groupId, shown) }),
  );
  if (IN_SESSION.has(topic)) filters.push({ queryKey: sessionKey });
  if (topic === 'taskMarks') filters.push({ queryKey: taskKeys.marks() });
  if (topic === 'courses') filters.push({ queryKey: accountKeys.me() });
  return filters;
}

const ACCOUNT_INVALIDATIONS: Record<AccountTopic, InvalidateQueryFilters[]> = {
  groups: [{ queryKey: sessionKey }],
  profile: [{ queryKey: accountKeys.me() }],
  security: [{ queryKey: accountKeys.all }],
};

const PLATFORM_INVALIDATIONS: Record<PlatformTopic, InvalidateQueryFilters[]> =
  {
    systemAnnouncements: [
      { queryKey: announcementKeys.system() },
      { queryKey: adminKeys.systemAnnouncements() },
    ],
    // Only superadmins stay signed in during a shutdown, on its controls.
    access: [
      { queryKey: accessStatusKey },
      { queryKey: adminKeys.accessControls() },
      { queryKey: adminKeys.attention() },
    ],
  };

/**
 * The event log is not reloaded from here: its newest entries are polled,
 * which also keeps a sign-in from reloading a log scrolled far back.
 */
const ADMIN_INVALIDATIONS: Record<AdminTopic, InvalidateQueryFilters[]> = {
  reports: [
    { queryKey: adminKeys.reports() },
    { queryKey: adminKeys.statsSummary() },
    { queryKey: adminKeys.attention() },
  ],
  // Reports tell whether the author is banned and the content still exists.
  users: [
    { queryKey: adminKeys.users() },
    { queryKey: adminKeys.stats() },
    { queryKey: adminKeys.reports() },
    { queryKey: adminKeys.attention() },
  ],
  groups: [
    { queryKey: adminKeys.groups() },
    { queryKey: adminKeys.stats() },
    { queryKey: adminKeys.reports() },
    { queryKey: adminKeys.attention() },
  ],
  networkBlocks: [
    { queryKey: adminKeys.security() },
    { queryKey: adminKeys.attention() },
  ],
};

function adminUserInvalidations(
  userId: string,
  topic: AdminUserTopic,
): InvalidateQueryFilters[] {
  switch (topic) {
    case 'sessions':
      return [{ queryKey: adminKeys.userSessions(userId) }];
  }
}

/**
 * What a stream that may have missed events reloads. The public stream only
 * carries the access status; reloading a signed-out session would try a
 * refresh the server refuses.
 */
function resyncFilters(signedIn: boolean): InvalidateQueryFilters {
  return signedIn ? {} : { queryKey: accessStatusKey };
}

/** The queries that may show what an event says changed. */
export function invalidationsFor(
  event: LiveEvent,
  signedIn: boolean,
): InvalidateQueryFilters[] {
  switch (event.scope) {
    case 'group':
      return groupInvalidations(event.groupId, event.topic);
    case 'account':
      return ACCOUNT_INVALIDATIONS[event.topic];
    case 'platform':
      return PLATFORM_INVALIDATIONS[event.topic];
    case 'admin':
      return ADMIN_INVALIDATIONS[event.topic];
    case 'adminUser':
      return adminUserInvalidations(event.userId, event.topic);
    // Only a link's own stream sends it, see `useLinkUpdates`.
    case 'invite':
      return [];
    case 'resync':
      return [resyncFilters(signedIn)];
  }
}
