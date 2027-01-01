import {
  infiniteQueryOptions,
  queryOptions,
  type QueryClient,
} from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type {
  AdminGroupListQuery,
  AdminUserListQuery,
  AnomalyRange,
  EventLogQuery,
  MetricsRange,
  ReportListQuery,
} from '@/modules/admin/types';
import { announcementKeys } from '@/modules/announcements/utils/announcementQueries';

/**
 * Everything the superadmin area loads. A change to an account or a group
 * invalidates its whole branch, the lists and detail pages included.
 */
export const adminKeys = {
  all: ['admin'] as const,
  attention: () => [...adminKeys.all, 'attention'] as const,
  stats: () => [...adminKeys.all, 'stats'] as const,
  statsSummary: () => [...adminKeys.stats(), 'summary'] as const,
  dailyActivity: () => [...adminKeys.stats(), 'daily'] as const,
  weeklyRhythm: () => [...adminKeys.stats(), 'weekly-rhythm'] as const,
  accountSecurity: () => [...adminKeys.stats(), 'account-security'] as const,
  accountActivity: () => [...adminKeys.stats(), 'account-activity'] as const,
  clientStats: () => [...adminKeys.stats(), 'clients'] as const,
  serverMetrics: (range: MetricsRange) =>
    [...adminKeys.all, 'server-metrics', range] as const,
  emails: () => [...adminKeys.all, 'emails'] as const,
  emailActivity: () => [...adminKeys.emails(), 'activity'] as const,
  emailQuota: () => [...adminKeys.emails(), 'quota'] as const,
  backgroundJobs: () => [...adminKeys.all, 'background-jobs'] as const,
  databases: () => [...adminKeys.all, 'databases'] as const,
  events: () => [...adminKeys.all, 'events'] as const,
  eventLog: (query: EventLogQuery) => [...adminKeys.events(), query] as const,
  latestEvents: (query: EventLogQuery) =>
    [...adminKeys.events(), 'latest', query] as const,
  users: () => [...adminKeys.all, 'users'] as const,
  userLists: () => [...adminKeys.users(), 'list'] as const,
  userList: (query: AdminUserListQuery) =>
    [...adminKeys.userLists(), query] as const,
  userDetails: () => [...adminKeys.users(), 'detail'] as const,
  user: (userId: string) => [...adminKeys.userDetails(), userId] as const,
  userMemberships: (userId: string) =>
    [...adminKeys.user(userId), 'groups'] as const,
  userSessions: (userId: string) =>
    [...adminKeys.user(userId), 'sessions'] as const,
  groups: () => [...adminKeys.all, 'groups'] as const,
  groupLists: () => [...adminKeys.groups(), 'list'] as const,
  groupList: (query: AdminGroupListQuery) =>
    [...adminKeys.groupLists(), query] as const,
  group: (groupId: string) =>
    [...adminKeys.groups(), 'detail', groupId] as const,
  groupMembers: (groupId: string) =>
    [...adminKeys.group(groupId), 'members'] as const,
  reports: () => [...adminKeys.all, 'reports'] as const,
  reportList: (query: ReportListQuery) =>
    [...adminKeys.reports(), query] as const,
  systemAnnouncements: () =>
    [...adminKeys.all, 'system-announcements'] as const,
  accessControls: () => [...adminKeys.all, 'access-controls'] as const,
  /** Blocking a network changes both the blocks and the anomalies' marks. */
  security: () => [...adminKeys.all, 'security'] as const,
  securityAnomalies: (range: AnomalyRange) =>
    [...adminKeys.security(), 'anomalies', range] as const,
  networkBlocks: () => [...adminKeys.security(), 'network-blocks'] as const,
};

/**
 * Reloads what a superadmin's action changed, what still needs attention, and
 * the newest log entries, which now include the action itself.
 */
export const refreshAfterAction = (
  queryClient: QueryClient,
  ...changed: (readonly unknown[])[]
) =>
  Promise.all(
    [...changed, adminKeys.attention(), adminKeys.events()].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );

/** Refreshes the managed announcements and the banner the admin sees in the app. */
export const refreshSystemAnnouncements = (queryClient: QueryClient) =>
  refreshAfterAction(
    queryClient,
    adminKeys.systemAnnouncements(),
    announcementKeys.system(),
  );

/**
 * What the navigation warns about and the overview shows is polled while the
 * superadmin area is on screen. Polling pauses in the background by default,
 * so a hidden tab costs nothing.
 */
const LIVE_POLL_MS = 60_000;
/** Figures that move slowly: daily totals and the mail statistics. */
const SLOW_POLL_MS = 300_000;

export const attentionQuery = () =>
  queryOptions({
    queryKey: adminKeys.attention(),
    queryFn: ({ signal }) => unwrap(api.GET('/admin/attention', { signal })),
    refetchInterval: LIVE_POLL_MS,
  });

export const adminStatsQuery = () =>
  queryOptions({
    queryKey: adminKeys.statsSummary(),
    queryFn: ({ signal }) => unwrap(api.GET('/admin/stats', { signal })),
    refetchInterval: LIVE_POLL_MS,
  });

export const dailyActivityQuery = () =>
  queryOptions({
    queryKey: adminKeys.dailyActivity(),
    queryFn: ({ signal }) => unwrap(api.GET('/admin/stats/daily', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const clientStatsQuery = () =>
  queryOptions({
    queryKey: adminKeys.clientStats(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/stats/clients', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const weeklyRhythmQuery = () =>
  queryOptions({
    queryKey: adminKeys.weeklyRhythm(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/stats/weekly-rhythm', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const accountSecurityQuery = () =>
  queryOptions({
    queryKey: adminKeys.accountSecurity(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/stats/account-security', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const accountActivityQuery = () =>
  queryOptions({
    queryKey: adminKeys.accountActivity(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/stats/account-activity', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const serverMetricsQuery = (range: MetricsRange) =>
  queryOptions({
    queryKey: adminKeys.serverMetrics(range),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/server-metrics', {
          params: { query: { range } },
          signal,
        }),
      ),
    refetchInterval: LIVE_POLL_MS,
  });

export const emailActivityQuery = () =>
  queryOptions({
    queryKey: adminKeys.emailActivity(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/emails/activity', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const emailQuotaQuery = () =>
  queryOptions({
    queryKey: adminKeys.emailQuota(),
    queryFn: ({ signal }) => unwrap(api.GET('/admin/emails/quota', { signal })),
    refetchInterval: SLOW_POLL_MS,
  });

export const backgroundJobsQuery = () =>
  queryOptions({
    queryKey: adminKeys.backgroundJobs(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/background-jobs', { signal })),
    refetchInterval: LIVE_POLL_MS,
  });

export const databasesQuery = () =>
  queryOptions({
    queryKey: adminKeys.databases(),
    queryFn: ({ signal }) => unwrap(api.GET('/admin/database', { signal })),
    refetchInterval: LIVE_POLL_MS,
  });

/** How often the newest entries are checked while they are shown. */
const NEWEST_POLL_MS = 15_000;

/** The newest entries about something, for the page of what they are about. */
export const latestEventsQuery = (query: EventLogQuery) =>
  queryOptions({
    queryKey: adminKeys.latestEvents(query),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/events', { params: { query }, signal })),
    refetchInterval: NEWEST_POLL_MS,
  });

/**
 * The most pages of the log that are kept current: a tall window loads a
 * second one right away.
 */
export const LIVE_LOG_PAGES = 2;

/**
 * The log from its newest (or oldest) entry on, a page per cursor. Only near
 * its start is it kept current: a disabled query neither polls nor refetches
 * on focus, mount or invalidation, and a refetch of a deeper log would reload
 * every page scrolled through, one after the other. Nor is it while its page
 * is kept alive out of sight, without `isShown`.
 */
export const eventLogQuery = (query: EventLogQuery, isShown = true) =>
  infiniteQueryOptions({
    queryKey: adminKeys.eventLog(query),
    // Typed by hand: inferred from context, the query's data type would be
    // fixed before `queryFn` names it.
    enabled: (cached: { state: { data?: { pages: readonly unknown[] } } }) =>
      isShown && (cached.state.data?.pages.length ?? 0) <= LIVE_LOG_PAGES,
    refetchInterval: NEWEST_POLL_MS,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET('/admin/events', {
          params: { query: { ...query, cursor: pageParam } },
          signal,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

/** One block of the user directory, keyed by `adminKeys.userList`. */
export const fetchAdminUsers = (
  query: AdminUserListQuery,
  signal: AbortSignal,
) => unwrap(api.GET('/admin/users', { params: { query }, signal }));

export const adminUserQuery = (userId: string) =>
  queryOptions({
    queryKey: adminKeys.user(userId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/users/{id}', {
          params: { path: { id: userId } },
          signal,
        }),
      ),
  });

export const adminUserMembershipsQuery = (userId: string) =>
  queryOptions({
    queryKey: adminKeys.userMemberships(userId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/users/{id}/groups', {
          params: { path: { id: userId } },
          signal,
        }),
      ),
  });

export const adminUserSessionsQuery = (userId: string) =>
  queryOptions({
    queryKey: adminKeys.userSessions(userId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/users/{id}/sessions', {
          params: { path: { id: userId } },
          signal,
        }),
      ),
  });

/** One block of the group directory, keyed by `adminKeys.groupList`. */
export const fetchAdminGroups = (
  query: AdminGroupListQuery,
  signal: AbortSignal,
) => unwrap(api.GET('/admin/groups', { params: { query }, signal }));

export const adminGroupQuery = (groupId: string) =>
  queryOptions({
    queryKey: adminKeys.group(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/groups/{id}', {
          params: { path: { id: groupId } },
          signal,
        }),
      ),
  });

export const adminGroupMembersQuery = (groupId: string) =>
  queryOptions({
    queryKey: adminKeys.groupMembers(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/groups/{id}/members', {
          params: { path: { id: groupId } },
          signal,
        }),
      ),
  });

/** Open reports oldest first, decided ones latest decision first. */
export const reportsQuery = (query: ReportListQuery) =>
  queryOptions({
    queryKey: adminKeys.reportList(query),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/reports', { params: { query }, signal })),
  });

/** Latest start first, as the server sends them. */
export const adminSystemAnnouncementsQuery = () =>
  queryOptions({
    queryKey: adminKeys.systemAnnouncements(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/system-announcements', { signal })),
  });

export const accessControlsQuery = () =>
  queryOptions({
    queryKey: adminKeys.accessControls(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/access-controls', { signal })),
  });

export const securityAnomaliesQuery = (range: AnomalyRange) =>
  queryOptions({
    queryKey: adminKeys.securityAnomalies(range),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/admin/security/anomalies', {
          params: { query: { range } },
          signal,
        }),
      ),
    refetchInterval: LIVE_POLL_MS,
  });

/** The blocks in effect, newest first. */
export const networkBlocksQuery = () =>
  queryOptions({
    queryKey: adminKeys.networkBlocks(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/admin/network-blocks', { signal })),
  });
