import type { EmailQuota } from '@/modules/admin/types';

/** From this share of the quota on, the quota warns that it runs out. */
export const EMAIL_QUOTA_WARNING_SHARE = 0.8;

/** How much of the quota is used, from 0 to 1, or null without a limit. */
export function emailQuotaShare({ used, limit }: EmailQuota): number | null {
  return limit ? Math.min(used / limit, 1) : null;
}

export function isEmailQuotaRunningOut(quota: EmailQuota): boolean {
  const share = emailQuotaShare(quota);
  return share !== null && share >= EMAIL_QUOTA_WARNING_SHARE;
}
