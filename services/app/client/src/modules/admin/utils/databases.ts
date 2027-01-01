import type { Databases, DatabaseStats } from '@/modules/admin/types';

export type DatabaseName = keyof Databases;

export const DATABASE_LABELS: Record<DatabaseName, string> = {
  app: 'API',
  auth: 'Authorization Server',
};

/**
 * Autovacuum steps in at a fifth of a table's rows; more dead rows than that
 * mean it falls behind. Small tables are left alone, where it hardly matters.
 */
const DEAD_ROW_SHARE = 0.2;
const MIN_DEAD_ROWS = 1000;

/** Whether a table holds more dead rows than autovacuum should leave. */
export function hasManyDeadRows(table: DatabaseStats['tables'][number]) {
  return (
    table.deadRows >= MIN_DEAD_ROWS &&
    table.deadRows > table.liveRows * DEAD_ROW_SHARE
  );
}
