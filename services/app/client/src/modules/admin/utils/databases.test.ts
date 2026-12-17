import { describe, expect, it } from 'vitest';
import type { DatabaseStats } from '@/modules/admin/types';
import {
  databaseNoticesOf,
  formatByteChange,
  formatQueryTime,
  hasManyDeadRows,
} from './databases';

const NOW = new Date('2026-12-10T08:00:00Z');

const healthy: DatabaseStats = {
  sizeBytes: 1024,
  connections: 10,
  maxConnections: 100,
  pool: { size: 4, idle: 2, max: 10 },
  cacheHitRatio: 0.999,
  tables: [],
  latestBackup: { sizeBytes: 1024, completedAt: '2026-12-09T07:30:00Z' },
};

const kindsOf = (stats: Partial<DatabaseStats>) =>
  databaseNoticesOf({ ...healthy, ...stats }, NOW).map((n) => n.kind);

describe('databaseNoticesOf', () => {
  it('has nothing to say about a healthy database', () => {
    expect(kindsOf({})).toEqual([]);
  });

  it('notices a missing backup', () => {
    expect(kindsOf({ latestBackup: null })).toEqual(['backup_missing']);
  });

  it('notices a backup older than a day and an hour', () => {
    expect(
      kindsOf({
        latestBackup: { sizeBytes: 1024, completedAt: '2026-12-09T06:30:00Z' },
      }),
    ).toEqual(['backup_overdue']);
  });

  it('notices connections and a pool close to their limits', () => {
    expect(
      kindsOf({ connections: 80, pool: { size: 10, idle: 2, max: 10 } }),
    ).toEqual(['connections_busy', 'pool_busy']);
    expect(kindsOf({ pool: { size: 10, idle: 3, max: 10 } })).toEqual([]);
  });

  it('notices reads that miss the cache', () => {
    expect(kindsOf({ cacheHitRatio: 0.95 })).toEqual(['cache_hits_low']);
    expect(kindsOf({ cacheHitRatio: null })).toEqual([]);
  });
});

describe('hasManyDeadRows', () => {
  const table = (liveRows: number, deadRows: number) => ({
    name: 'tasks',
    totalBytes: 0,
    liveRows,
    deadRows,
  });

  it('flags dead rows beyond a fifth of the live ones', () => {
    expect(hasManyDeadRows(table(10_000, 2_500))).toBe(true);
    expect(hasManyDeadRows(table(10_000, 1_500))).toBe(false);
  });

  it('leaves small tables alone', () => {
    expect(hasManyDeadRows(table(100, 900))).toBe(false);
  });
});

describe('formatByteChange', () => {
  it('signs growth and shrinkage', () => {
    expect(formatByteChange(1536 * 1024, 'en')).toBe('+1.5 MB');
    expect(formatByteChange(-2048, 'en')).toBe('−2 kB');
  });

  it('leaves no change unsigned', () => {
    expect(formatByteChange(0, 'en')).toBe('0 byte');
  });
});

describe('formatQueryTime', () => {
  it('shows fast queries in milliseconds', () => {
    expect(formatQueryTime(0.123, 'en')).toBe('0.12 ms');
    expect(formatQueryTime(42.4, 'en')).toBe('42 ms');
  });

  it('shows slow queries in seconds', () => {
    expect(formatQueryTime(2345, 'en')).toBe('2.3 sec');
  });
});
