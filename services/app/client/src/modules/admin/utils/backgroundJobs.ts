import type { BackgroundJob } from '@/modules/admin/types';

interface JobTexts {
  label: string;
  /** What it does, and when what it handles is due. */
  rule: string;
}

/** What the scheduled jobs are for, by the name they are scheduled under. */
const JOB_TEXTS: Readonly<Record<string, JobTexts>> = {
  'cleanup-web-sessions': {
    label: 'Sessions',
    rule: 'Deletes web sign-ins once they expire, after 7 days',
  },
  'cleanup-deleted-accounts': {
    label: 'Deleted accounts',
    rule: 'Removes what is left 1 hour after the deletion',
  },
  'cleanup-group-invites': {
    label: 'Invite links',
    rule: 'Deletes them 28 days after they expired, were used, or were revoked',
  },
  'cleanup-share-links': {
    label: 'Shared links',
    rule: 'Deletes links to tasks and notes, and to ask for invites, after 7 days',
  },
  'cleanup-user-activity': {
    label: 'Activity log',
    rule: 'Deletes entries older than 28 days',
  },
  'cleanup-security-events': {
    label: 'Security events',
    rule: 'Deletes entries older than 90 days',
  },
  'cleanup-old-items': {
    label: 'Tasks',
    rule: 'Deletes them 90 days to 2 years after their due date, as the group chose',
  },
  'cleanup-old-schedule-subs': {
    label: 'Schedule changes',
    rule: 'Deletes them 90 days to 2 years after their day, as the group chose',
  },
  'cleanup-old-homework-lessons': {
    label: 'Homework answers',
    rule: 'Deletes them 1 year after the lesson',
  },
  'cleanup-recap-days': {
    label: 'Recap days',
    rule: 'Deletes them 15 days after each day',
  },
  'cleanup-system-announcements': {
    label: 'Announcements',
    rule: 'Deletes them once they end',
  },
  'cleanup-decided-reports': {
    label: 'Reports',
    rule: 'Deletes them 90 days after the decision',
  },
  'asset-sweep': {
    label: 'Files on Cloudinary',
    rule: 'Deletes removed files right away and unused uploads after 24 hours',
  },
  'late-screening': {
    label: 'Unscreened uploads',
    rule: 'Screens files again that Google Gemini gave no answer for, and is behind when one waits for more than 1 hour',
  },
  'database-backup': {
    label: 'API database backup',
    rule: 'Runs daily, encrypted, kept for 30 days',
  },
  'cleanup-auth-state': {
    label: 'Sign-in data',
    rule: 'Deletes expired sign-ins, codes, and checks, and revoked sessions after 7 days',
  },
  'cleanup-auth-security-events': {
    label: 'Sign-in security events',
    rule: 'Deletes entries older than 90 days',
  },
  'auth-database-backup': {
    label: 'Authorization server backup',
    rule: 'Runs daily, encrypted, kept for 30 days',
  },
  'auth-event-outbox': {
    label: 'Sign-in event outbox',
    rule: 'Passes events on to Redis within seconds',
  },
  'auth-event-consumer': {
    label: 'Sign-in event consumer',
    rule: 'Applies those events in the API within seconds, and is behind while Redis can’t be reached',
  },
};

export interface DescribedJob extends BackgroundJob {
  label: string;
  rule?: string;
}

/** A job without a text still shows, under its scheduled name. */
const describeJob = (job: BackgroundJob): DescribedJob => ({
  ...job,
  ...(JOB_TEXTS[job.job] ?? { label: job.job }),
});

/** The jobs with what each is for, those that are behind first. */
export function describedJobs(jobs: readonly BackgroundJob[]): DescribedJob[] {
  return jobs
    .map(describeJob)
    .toSorted(
      (a, b) =>
        Number(b.overdueCount > 0) - Number(a.overdueCount > 0) ||
        a.label.localeCompare(b.label),
    );
}
