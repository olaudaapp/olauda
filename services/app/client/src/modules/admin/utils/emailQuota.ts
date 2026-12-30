import type { EmailQuota } from '@/modules/admin/types';

/** From this share of a quota on, it warns that it runs out. */
const WARNING_SHARE = 0.8;

export const isQuotaRunningOut = (share: number | null) =>
  share !== null && share >= WARNING_SHARE;

/** How much of a quota is used, from 0 to 1, or null without a limit. */
export function quotaShare({
  used,
  limit,
}: Pick<EmailQuota, 'used' | 'limit'>): number | null {
  return limit ? Math.min(used / limit, 1) : null;
}
