import type { DatabaseStats } from '@/modules/admin/types';
import { formatByteSize } from './metricFormat';

/** The backup runs daily; an hour to spare before it counts as missed. */
const BACKUP_INTERVAL_MS = 25 * 60 * 60 * 1000;

export type BackupState = 'ok' | 'overdue' | 'missing';

/** Whether the latest backup is recent enough, as the background jobs judge it. */
export function backupStateOf(
  backups: DatabaseStats['backups'],
  now: Date,
): BackupState {
  const latest = backups[0];
  if (!latest) return 'missing';
  const age = now.getTime() - new Date(latest.completedAt).getTime();
  return age > BACKUP_INTERVAL_MS ? 'overdue' : 'ok';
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
