import type { EmailQuota } from '@/modules/admin/types';
import { daysBetween } from '@/common/utils/isoDate';

/** From this share of the quota on, the quota bar warns that it runs out. */
export const EMAIL_QUOTA_WARNING_SHARE = 0.8;

/** How much of the quota is used, from 0 to 1, or null without a limit. */
export function emailQuotaShare({ used, limit }: EmailQuota): number | null {
  return limit ? Math.min(used / limit, 1) : null;
}

/** Calendar days until the quota resets: 0 on the day itself. */
export function daysUntilReset(
  { resetsAt }: EmailQuota,
  now = new Date(),
): number {
  return Math.max(daysBetween(now, new Date(resetsAt)), 0);
}
