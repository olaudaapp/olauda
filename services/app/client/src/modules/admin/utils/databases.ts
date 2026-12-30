import type { Databases, DatabaseStats } from '@/modules/admin/types';
import { formatShare } from './format';

export type DatabaseName = keyof Databases;

export const DATABASE_LABELS: Record<DatabaseName, string> = {
  app: 'API',
  auth: 'Authorization Server',
};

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

/** The parts of a database's figures that can need a look. */
export type DatabaseConcern = 'backup' | 'connections' | 'pool' | 'cacheHits';

export interface DatabaseNotice {
  concerns: DatabaseConcern;
  text: string;
}

/** What needs a look on a database, worst first; empty while all is well. */
export function databaseNoticesOf(
  stats: DatabaseStats,
  now: Date,
): DatabaseNotice[] {
  const { latestBackup: backup, connections, maxConnections, pool } = stats;
  const notices: DatabaseNotice[] = [];

  if (!backup) {
    notices.push({ concerns: 'backup', text: 'No backup was recorded yet' });
  } else if (
    now.getTime() - new Date(backup.completedAt).getTime() >
    BACKUP_INTERVAL_MS
  ) {
    notices.push({
      concerns: 'backup',
      text: 'The last backup is more than a day old',
    });
  }
  if (isBusy(connections, maxConnections)) {
    notices.push({
      concerns: 'connections',
      text: `${connections} of ${maxConnections} connections are in use`,
    });
  }
  const poolUsed = pool.size - pool.idle;
  if (isBusy(poolUsed, pool.max)) {
    notices.push({
      concerns: 'pool',
      text: `${poolUsed} of ${pool.max} connections in the pool are in use`,
    });
  }
  if (
    stats.cacheHitRatio != null &&
    stats.cacheHitRatio < MIN_CACHE_HIT_RATIO
  ) {
    notices.push({
      concerns: 'cacheHits',
      text: `Only ${formatShare(stats.cacheHitRatio)} of reads are served from memory`,
    });
  }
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
