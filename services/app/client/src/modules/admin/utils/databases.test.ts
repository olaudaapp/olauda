import { describe, expect, it } from 'vitest';
import type { DatabaseStats } from '@/modules/admin/types';
import { databaseNoticesOf, hasManyDeadRows } from './databases';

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

const concernsOf = (stats: Partial<DatabaseStats>) =>
  databaseNoticesOf({ ...healthy, ...stats }, NOW).map((n) => n.concerns);

describe('databaseNoticesOf', () => {
  it('has nothing to say about a healthy database', () => {
    expect(concernsOf({})).toEqual([]);
  });

  it('notices a missing backup', () => {
    expect(concernsOf({ latestBackup: null })).toEqual(['backup']);
  });

  it('notices a backup older than a day and an hour', () => {
    expect(
      concernsOf({
        latestBackup: { sizeBytes: 1024, completedAt: '2026-12-09T06:30:00Z' },
      }),
    ).toEqual(['backup']);
  });

  it('notices connections and a pool close to their limits', () => {
    expect(
      concernsOf({ connections: 80, pool: { size: 10, idle: 2, max: 10 } }),
    ).toEqual(['connections', 'pool']);
    expect(concernsOf({ pool: { size: 10, idle: 3, max: 10 } })).toEqual([]);
  });

  it('notices reads that miss the cache', () => {
    expect(concernsOf({ cacheHitRatio: 0.95 })).toEqual(['cacheHits']);
    expect(concernsOf({ cacheHitRatio: null })).toEqual([]);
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
