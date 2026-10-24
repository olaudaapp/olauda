import type { AttachmentQuota } from '@/api/schema';

export interface HeldFiles {
  own: number;
  total: number;
}

export interface AttachmentQuotaViolation {
  limit: 'perUploader' | 'total';
  max: number;
  /** How many files may still be added; 0 once the limit is reached. */
  remaining: number;
}

/**
 * Checks a whole selection at once, so it is either uploaded completely or not
 * at all. Reports the limit that leaves less room, since that one decides how
 * many files the member may pick instead.
 */
export function attachmentQuotaViolation(
  quota: AttachmentQuota,
  held: HeldFiles,
  adding: number,
): AttachmentQuotaViolation | null {
  const ownRemaining = quota.perUploader - held.own;
  const totalRemaining = quota.total - held.total;

  if (adding <= Math.min(ownRemaining, totalRemaining)) return null;

  return ownRemaining <= totalRemaining
    ? {
        limit: 'perUploader',
        max: quota.perUploader,
        remaining: Math.max(ownRemaining, 0),
      }
    : {
        limit: 'total',
        max: quota.total,
        remaining: Math.max(totalRemaining, 0),
      };
}
