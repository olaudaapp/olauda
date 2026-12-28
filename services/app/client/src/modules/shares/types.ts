import type { SharedContentDto } from '@/api/schema';

/** A task or note, as opposed to the link that shows it. */
export interface ShareTarget {
  kind: SharedContentDto['kind'];
  id: string;
}
