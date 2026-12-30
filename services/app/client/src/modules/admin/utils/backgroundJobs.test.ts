import { describe, expect, it } from 'vitest';
import { describedJobs } from './backgroundJobs';

describe('describedJobs', () => {
  it('puts the jobs that are behind first and keeps unknown ones', () => {
    const jobs = describedJobs([
      { job: 'cleanup-recap-days', overdueCount: 0 },
      { job: 'asset-sweep', overdueCount: 0 },
      { job: 'cleanup-from-the-future', overdueCount: 3 },
    ]);

    expect(jobs.map(({ label }) => label)).toEqual([
      'cleanup-from-the-future',
      'Files on Cloudinary',
      'Recap days',
    ]);
  });
});
