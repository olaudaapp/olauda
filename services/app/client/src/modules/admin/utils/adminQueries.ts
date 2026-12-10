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
import { isNewestPage } from './eventLog';

/**
 * Everything the superadmin area loads. A change to an account or a group
 * invalidates its whole branch, the lists and detail pages included.
 */
export const adminKeys = {
  all: ['admin'] as const,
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

/** Refreshes the managed announcements and the banner the admin sees in the app. */
export function invalidateSystemAnnouncements(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: adminKeys.systemAnnouncements(),
    }),
    queryClient.invalidateQueries({ queryKey: announcementKeys.system() }),
  ]);
}

/**
 * The overview's figures that move with use, and the server's load, are
 * polled while the page is visible. Polling pauses in the background by
 * default, so a hidden tab costs nothing.
 */
const LIVE_POLL_MS = 60_000;
/** Figures that move slowly: daily totals and the mail statistics. */
const SLOW_POLL_MS = 300_000;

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

/** How often the newest entries are checked while the log is shown. */
const NEWEST_POLL_MS = 15_000;

/**
 * The log from its newest (or oldest) entry on, a page per cursor. Only the
 * newest page is kept current: a disabled query neither polls nor refetches
 * on focus, mount or invalidation, and a refetch of a deeper log would reload
 * every page scrolled through, one after the other.
 */
export const eventLogQuery = (query: EventLogQuery) =>
  infiniteQueryOptions({
    queryKey: adminKeys.eventLog(query),
    // Vue Query reads `enabled` as a getter, so the check takes the query one
    // call deeper, where TanStack Query passes it.
    enabled:
      () => (cached: { state: { data?: { pages: readonly unknown[] } } }) =>
        isNewestPage(cached.state.data),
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
