import type { ServerMetrics } from '@/modules/admin/types';
import { recentAverage } from './series';

/** From this share of a capacity on, it shows as running out. */
const DANGER_SHARE = 0.9;
/** Long enough that one busy moment is no overload. */
const RECENT_SECONDS = 5 * 60;

export const isNearCapacity = (share: number) => share >= DANGER_SHARE;

/** The CPU load of the last minutes as a share of all cores at full load. */
export function cpuShare({ load, end }: ServerMetrics): number | null {
  const percent = load ? recentAverage(load.cpu, end, RECENT_SECONDS) : null;
  return percent === null ? null : Math.min(percent / 100, 1);
}

/** The memory in use over the last minutes, as a share of what the server has. */
export function memoryShare({
  memory,
  memoryTotalBytes,
  end,
}: ServerMetrics): number | null {
  const used = recentAverage(memory, end, RECENT_SECONDS);
  if (used === null || !memoryTotalBytes) return null;
  return Math.min(used / memoryTotalBytes, 1);
}

export function diskShare({ disk }: ServerMetrics): number | null {
  return disk?.totalBytes ? disk.usedBytes / disk.totalBytes : null;
}
