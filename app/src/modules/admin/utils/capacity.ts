import type { ServerMetrics } from '@/modules/admin/types';
import { averageOf } from '@/modules/admin/utils/metricFormat';

/** From this share of a capacity on, it shows as running out. */
export const CAPACITY_DANGER_SHARE = 0.9;

export const isNearCapacity = (share: number) => share >= CAPACITY_DANGER_SHARE;

/**
 * The CPU load averaged over the window, as a share of all cores at full
 * load: Hetzner reports 100 % per core, so 50 % on two cores is a quarter.
 */
export function serverLoadShare({
  cpu,
  cpuCores,
}: ServerMetrics): number | null {
  const average = averageOf(cpu.map((point) => point.value ?? null));
  if (average === null || cpuCores <= 0) return null;
  return Math.min(average / (cpuCores * 100), 1);
}

/** The memory in use averaged over the window, as a share of the memory the server has. */
export function memoryShare({
  memory,
  memoryTotalBytes,
}: ServerMetrics): number | null {
  const average = averageOf(memory.map((point) => point.value ?? null));
  if (average === null || !memoryTotalBytes) return null;
  return Math.min(average / memoryTotalBytes, 1);
}
