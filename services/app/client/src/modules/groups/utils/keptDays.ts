import type { GroupType } from '@/modules/groups/types';

/** How many days a group can keep its tasks and schedule changes. */
export type KeptDays = 90 | 365 | 730;

/** Mirrors the server's `KeptDays`: only finals reach back further than a year. */
export const keptDaysOptions = (groupType: GroupType): KeptDays[] =>
  groupType === 'abitur' ? [90, 365, 730] : [90, 365];
