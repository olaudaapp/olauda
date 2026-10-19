import type { CleanupJob } from '@/modules/admin/types';

/** How many of the scheduled cleanups have rows left they should have removed. */
export function countOverdueJobs(jobs: readonly CleanupJob[]): number {
  return jobs.filter((job) => job.overdueCount > 0).length;
}
