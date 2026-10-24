import type { EmailQuota } from '@/modules/admin/types';

/** From this share of the quota on, the quota bar warns that it runs out. */
export const EMAIL_QUOTA_WARNING_SHARE = 0.8;

const DAY_MS = 24 * 60 * 60 * 1000;

/** How much of the quota is used, from 0 to 1, or null without a limit. */
export function emailQuotaShare({ used, limit }: EmailQuota): number | null {
  return limit ? Math.min(used / limit, 1) : null;
}

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Calendar days until the quota resets: 0 on the day itself. */
export function daysUntilReset(
  { resetsAt }: EmailQuota,
  now = new Date(),
): number {
  // Rounded, because a day across a DST change is an hour shorter or longer.
  const days = Math.round(
    (startOfDay(new Date(resetsAt)) - startOfDay(now)) / DAY_MS,
  );
  return Math.max(days, 0);
}
