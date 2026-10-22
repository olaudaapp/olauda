import type { BackgroundJob } from '@/modules/admin/types';

/** How many of the scheduled background jobs have rows left they should have removed. */
export function countOverdueJobs(jobs: readonly BackgroundJob[]): number {
  return jobs.filter((job) => job.overdueCount > 0).length;
}
