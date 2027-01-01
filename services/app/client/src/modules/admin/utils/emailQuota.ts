import type { EmailQuota } from '@/modules/admin/types';

/** How much of a quota is used, from 0 to 1, or null without a limit. */
export function quotaShare({
  used,
  limit,
}: Pick<EmailQuota, 'used' | 'limit'>): number | null {
  return limit ? Math.min(used / limit, 1) : null;
}
