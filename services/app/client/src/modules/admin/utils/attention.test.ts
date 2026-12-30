import { describe, expect, it } from 'vitest';
import type {
  DatabaseStats,
  EmailQuota,
  SecurityAnomalies,
  ServerMetrics,
} from '@/modules/admin/types';
import { attentionItems, type AttentionSources } from './attention';

const NOW = new Date('2026-12-30T12:00:00Z');

const keysOf = (sources: AttentionSources) =>
  attentionItems(sources, NOW).map(({ key }) => key);

const network = (
  change: Partial<SecurityAnomalies['networks'][number]> = {},
) => ({
  network: '203.0.113.7/32',
  failures: 40,
  accounts: 6,
  successes: 0,
  blocked: false,
  lastAttemptAt: '2026-12-30T11:55:00Z',
  ...change,
});
const anomalies = (
  networks: SecurityAnomalies['networks'],
  stolenSessions = 0,
): SecurityAnomalies => ({
  since: '2026-12-29T12:00:00Z',
  failedSignIns: 40,
  failedSecondFactors: 0,
  lockouts: 0,
  stolenSessions,
  networks,
  accounts: [],
});

const database: DatabaseStats = {
  sizeBytes: 1,
  connections: 1,
  maxConnections: 100,
  pool: { size: 1, idle: 1, max: 10 },
  tables: [],
  latestBackup: { sizeBytes: 1, completedAt: '2026-12-30T03:00:00Z' },
};

const metrics = (change: Partial<ServerMetrics> = {}): ServerMetrics => ({
  start: 0,
  end: 600,
  load: { cores: 4, cpu: [], networkIn: [], networkOut: [] },
  memory: [],
  ...change,
});

const quota = (change: Partial<EmailQuota> = {}): EmailQuota => ({
  used: 10,
  limit: 3000,
  resetsAt: '2027-01-01T12:00:00Z',
  ...change,
});

describe('attentionItems', () => {
  it('tells what all attacking networks did together', () => {
    const security = anomalies([
      network({ failures: 40, lastAttemptAt: '2026-12-29T16:00:00Z' }),
      network({
        failures: 15,
        successes: 2,
        lastAttemptAt: '2026-12-30T11:58:00Z',
      }),
    ]);
    expect(attentionItems({ security }, NOW)[0]).toMatchObject({
      title: '2 networks keep failing to sign in',
      detail: '55 failures, the last 2 minutes ago, 2 got in',
    });
  });

  it('has nothing to say while all is well, or before anything has loaded', () => {
    expect(keysOf({})).toEqual([]);
    expect(
      keysOf({
        access: { shutdown: false, registrationPaused: false },
        security: anomalies([]),
        metrics: metrics(),
        jobs: [{ job: 'asset-sweep', overdueCount: 0 }],
        databases: { app: database, auth: database },
        emails: quota(),
        stats: {
          userCount: 1,
          newUsersThisWeek: 0,
          groupCount: 1,
          newGroupsThisWeek: 0,
          reportCount: 0,
        },
      }),
    ).toEqual([]);
  });

  it('tells of a shutdown rather than of the sign-ups it closes', () => {
    expect(
      keysOf({ access: { shutdown: true, registrationPaused: true } }),
    ).toEqual(['shutdown']);
  });

  it('puts faults before reports that wait', () => {
    const items = attentionItems(
      {
        jobs: [{ job: 'asset-sweep', overdueCount: 2 }],
        stats: {
          userCount: 1,
          newUsersThisWeek: 0,
          groupCount: 1,
          newGroupsThisWeek: 0,
          reportCount: 2,
          oldestReportAt: '2026-12-29T12:00:00Z',
        },
      },
      NOW,
    );
    expect(items).toMatchObject([
      { urgent: true, detail: 'Files on Cloudinary' },
      {
        urgent: false,
        title: '2 reports to decide',
        detail: 'The oldest came in 1 day ago',
      },
    ]);
  });

  describe('about sign-ins', () => {
    it('reports an attack that still gets through', () => {
      expect(keysOf({ security: anomalies([network()]) })).toEqual(['attack']);
    });

    it('leaves out blocked networks, a few typos and a school’s address', () => {
      expect(
        keysOf({
          security: anomalies([
            network({ blocked: true }),
            network({ failures: 4 }),
            network({ failures: 15, successes: 300 }),
          ]),
        }),
      ).toEqual([]);
    });

    it('reports stolen sessions', () => {
      expect(keysOf({ security: anomalies([], 1) })).toEqual([
        'stolen-sessions',
      ]);
    });
  });

  it('names the database a notice is about', () => {
    expect(
      attentionItems(
        {
          databases: {
            app: database,
            auth: { ...database, latestBackup: null },
          },
        },
        NOW,
      ),
    ).toMatchObject([
      {
        key: 'database-auth-backup',
        to: { name: 'admin-databases', query: { database: 'auth' } },
      },
    ]);
  });

  it('reports what the server runs out of, and metrics it cannot get', () => {
    expect(
      keysOf({
        metrics: metrics({
          load: undefined,
          loadError: 'HETZNER_TOKEN_REJECTED',
          disk: { usedBytes: 95, totalBytes: 100 },
        }),
      }),
    ).toEqual(['server-load', 'disk']);
  });

  it('watches the emails of the month and of the day', () => {
    expect(keysOf({ emails: quota({ used: 2500 }) })).toEqual(['emails-month']);
    expect(
      keysOf({ emails: quota({ daily: { used: 95, limit: 100 } }) }),
    ).toEqual(['emails-day']);
  });
});
