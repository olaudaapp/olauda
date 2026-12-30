import type { RouteLocationRaw } from 'vue-router';
import type {
  AccessControls,
  AdminStats,
  BackgroundJob,
  Databases,
  EmailQuota,
  SecurityAnomalies,
  ServerMetrics,
} from '@/modules/admin/types';
import { ADMIN_PAGES, type AdminPageId } from './adminPages';
import { describedJobs } from './backgroundJobs';
import { cpuShare, diskShare, isNearCapacity, memoryShare } from './capacity';
import {
  DATABASE_LABELS,
  databaseNoticesOf,
  type DatabaseName,
} from './databases';
import { isQuotaRunningOut, quotaShare } from './emailQuota';
import {
  formatAgo,
  formatByteSize,
  formatNetwork,
  formatShare,
  plural,
} from './format';
import { LOAD_ERRORS } from './serverMetrics';

/** Something a superadmin should look at. */
export interface AttentionItem {
  key: string;
  /** Whose badge in the navigation counts it. */
  page: AdminPageId;
  to: RouteLocationRaw;
  title: string;
  detail?: string;
  /** Something is wrong, rather than work that waits. */
  urgent: boolean;
}

/** What the items are drawn from, each part missing until it has loaded. */
export interface AttentionSources {
  access?: AccessControls;
  security?: SecurityAnomalies;
  metrics?: ServerMetrics;
  jobs?: readonly BackgroundJob[];
  databases?: Databases;
  emails?: EmailQuota;
  stats?: AdminStats;
}

const NETWORK_MIN_FAILURES = 10;

const pageOf = (page: AdminPageId) => ({ name: ADMIN_PAGES[page].route });

const fault = (
  key: string,
  page: AdminPageId,
  title: string,
  detail?: string,
  to: RouteLocationRaw = pageOf(page),
): AttentionItem => ({ key, page, to, title, detail, urgent: true });

function accessItems({ shutdown, registrationPaused }: AccessControls) {
  // Shutdown closes sign-ups as well, so it is the one worth telling.
  if (shutdown) {
    return [
      fault(
        'shutdown',
        'access',
        'Shutdown is on',
        'Only superadmins can use Olauda',
      ),
    ];
  }
  return registrationPaused
    ? [
        fault(
          'registration-paused',
          'access',
          'Sign-ups are paused',
          'Nobody can create an account',
        ),
      ]
    : [];
}

/**
 * Networks that still get through and mostly fail. A school's shared address
 * sees typos all day, but far more sign-ins that work.
 */
const attackingNetworks = ({ networks }: SecurityAnomalies) =>
  networks.filter(
    ({ blocked, failures, successes }) =>
      !blocked && failures >= NETWORK_MIN_FAILURES && failures > successes,
  );

function securityItems(anomalies: SecurityAnomalies, now: Date) {
  const items: AttentionItem[] = [];
  const attacks = attackingNetworks(anomalies);
  const [worst] = attacks;
  if (worst) {
    const latest = attacks.reduce(
      (last, { lastAttemptAt }) =>
        lastAttemptAt > last ? lastAttemptAt : last,
      worst.lastAttemptAt,
    );
    const sum = (count: (network: (typeof attacks)[number]) => number) =>
      attacks.reduce((total, network) => total + count(network), 0);
    const failures = plural(
      sum((network) => network.failures),
      'failure',
    );
    const successes = sum((network) => network.successes);
    items.push(
      fault(
        'attack',
        'security',
        attacks.length === 1
          ? `${formatNetwork(worst.network)} keeps failing to sign in`
          : `${attacks.length} networks keep failing to sign in`,
        `${failures}, the last ${formatAgo(latest, now)}, ${successes || 'none'} got in`,
      ),
    );
  }
  if (anomalies.stolenSessions > 0) {
    items.push(
      fault(
        'stolen-sessions',
        'security',
        `${plural(anomalies.stolenSessions, 'stolen session')} in the last 24 hours`,
        'A used token came back, so the session was ended',
        {
          name: ADMIN_PAGES.log.route,
          query: { type: 'auth:refresh_token_reused' },
        },
      ),
    );
  }
  return items;
}

function serverItems(metrics: ServerMetrics) {
  const items: AttentionItem[] = [];
  if (!metrics.load) {
    items.push(
      fault(
        'server-load',
        'server',
        'CPU and network can’t be read',
        LOAD_ERRORS[metrics.loadError ?? 'HETZNER_UNREACHABLE'],
      ),
    );
  }
  const figures = [
    ['CPU', cpuShare(metrics)],
    ['Memory', memoryShare(metrics)],
    ['Disk', diskShare(metrics)],
  ] as const;
  for (const [label, share] of figures) {
    if (share === null || !isNearCapacity(share)) continue;
    items.push(
      fault(
        label.toLowerCase(),
        'server',
        `${label} is at ${formatShare(share)}`,
        label === 'Disk' && metrics.disk
          ? `${formatByteSize(metrics.disk.totalBytes - metrics.disk.usedBytes)} left`
          : 'Over the last 5 minutes',
      ),
    );
  }
  return items;
}

function jobItems(jobs: readonly BackgroundJob[]) {
  const overdue = describedJobs(jobs).filter(
    ({ overdueCount }) => overdueCount > 0,
  );
  return overdue.length
    ? [
        fault(
          'jobs',
          'jobs',
          overdue.length === 1
            ? '1 background job is behind'
            : `${overdue.length} background jobs are behind`,
          overdue.map(({ label }) => label).join(', '),
        ),
      ]
    : [];
}

function databaseItems(databases: Databases, now: Date) {
  return (Object.keys(DATABASE_LABELS) as DatabaseName[]).flatMap((name) =>
    databaseNoticesOf(databases[name], now).map(({ concerns, text }) =>
      fault(
        `database-${name}-${concerns}`,
        'databases',
        text,
        `${DATABASE_LABELS[name]} database`,
        { ...pageOf('databases'), query: { database: name } },
      ),
    ),
  );
}

function emailItems({ used, limit, resetsAt, daily }: EmailQuota, now: Date) {
  const items: AttentionItem[] = [];
  const month = quotaShare({ used, limit });
  if (month !== null && isQuotaRunningOut(month)) {
    items.push(
      fault(
        'emails-month',
        'emails',
        `${formatShare(month)} of this month’s emails are used`,
        `Starts over ${formatAgo(resetsAt, now)}`,
      ),
    );
  }
  const day = daily ? quotaShare(daily) : null;
  if (day !== null && isQuotaRunningOut(day)) {
    items.push(
      fault(
        'emails-day',
        'emails',
        `${formatShare(day)} of today’s emails are used`,
        'Beyond the limit, nobody gets a sign-in code',
      ),
    );
  }
  return items;
}

function reportItems({ reportCount, oldestReportAt }: AdminStats, now: Date) {
  if (!reportCount) return [];
  return [
    {
      key: 'reports',
      page: 'reports' as const,
      to: pageOf('reports'),
      title: `${plural(reportCount, 'report')} to decide`,
      detail: oldestReportAt
        ? `The oldest came in ${formatAgo(oldestReportAt, now)}`
        : undefined,
      urgent: false,
    },
  ];
}

/** Everything that needs a look, faults before the work that waits. */
export function attentionItems(
  sources: AttentionSources,
  now: Date,
): AttentionItem[] {
  const { access, security, metrics, jobs, databases, emails, stats } = sources;
  return [
    ...(access ? accessItems(access) : []),
    ...(security ? securityItems(security, now) : []),
    ...(metrics ? serverItems(metrics) : []),
    ...(databases ? databaseItems(databases, now) : []),
    ...(jobs ? jobItems(jobs) : []),
    ...(emails ? emailItems(emails, now) : []),
    ...(stats ? reportItems(stats, now) : []),
  ];
}
