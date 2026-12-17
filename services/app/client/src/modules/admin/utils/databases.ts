import type { DatabaseStats } from '@/modules/admin/types';
import { formatByteSize } from './metricFormat';

/** The backup runs daily; an hour to spare before it counts as missed. */
const BACKUP_INTERVAL_MS = 25 * 60 * 60 * 1000;
/** Connections in use from this share of the limit on leave little room for a burst. */
const BUSY_SHARE = 0.8;
/** A database that fits in memory serves nearly every read from it. */
const MIN_CACHE_HIT_RATIO = 0.99;
/**
 * Autovacuum steps in at a fifth of a table's rows; more dead rows than that
 * mean it falls behind. Small tables are left alone, where it hardly matters.
 */
const DEAD_ROW_SHARE = 0.2;
const MIN_DEAD_ROWS = 1000;

/** Something on a database that needs a look, worst first. */
export type DatabaseNotice =
  | { kind: 'backup_missing' }
  | { kind: 'backup_overdue' }
  | { kind: 'connections_busy'; used: number; limit: number }
  | { kind: 'pool_busy'; used: number; limit: number }
  | { kind: 'cache_hits_low'; ratio: number };

/** What stands out on a database; empty while all is well. */
export function databaseNoticesOf(
  stats: DatabaseStats,
  now: Date,
): DatabaseNotice[] {
  const notices: DatabaseNotice[] = [];
  const backup = stats.latestBackup;
  if (!backup) notices.push({ kind: 'backup_missing' });
  else if (
    now.getTime() - new Date(backup.completedAt).getTime() >
    BACKUP_INTERVAL_MS
  )
    notices.push({ kind: 'backup_overdue' });
  if (isBusy(stats.connections, stats.maxConnections))
    notices.push({
      kind: 'connections_busy',
      used: stats.connections,
      limit: stats.maxConnections,
    });
  const poolUsed = stats.pool.size - stats.pool.idle;
  if (isBusy(poolUsed, stats.pool.max))
    notices.push({ kind: 'pool_busy', used: poolUsed, limit: stats.pool.max });
  if (stats.cacheHitRatio != null && stats.cacheHitRatio < MIN_CACHE_HIT_RATIO)
    notices.push({ kind: 'cache_hits_low', ratio: stats.cacheHitRatio });
  return notices;
}

function isBusy(used: number, limit: number) {
  return limit > 0 && used >= limit * BUSY_SHARE;
}

/** Whether a table holds more dead rows than autovacuum should leave. */
export function hasManyDeadRows(table: DatabaseStats['tables'][number]) {
  return (
    table.deadRows >= MIN_DEAD_ROWS &&
    table.deadRows > table.liveRows * DEAD_ROW_SHARE
  );
}

/** A change in size with its sign, such as “+1.5 MB”. */
export function formatByteChange(bytes: number, locale: string) {
  const size = formatByteSize(Math.abs(bytes), locale);
  if (bytes === 0) return size;
  return `${bytes > 0 ? '+' : '−'}${size}`;
}

/** A query's run time: milliseconds below a second, seconds above. */
export function formatQueryTime(ms: number, locale: string) {
  return ms < 1000
    ? ms.toLocaleString(locale, {
        style: 'unit',
        unit: 'millisecond',
        maximumFractionDigits: ms < 10 ? 2 : 0,
      })
    : (ms / 1000).toLocaleString(locale, {
        style: 'unit',
        unit: 'second',
        maximumFractionDigits: 1,
      });
}
