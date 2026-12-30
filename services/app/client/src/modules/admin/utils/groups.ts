import type { AdminGroup } from '@/modules/admin/types';

export const GROUP_TYPE_LABELS: Record<AdminGroup['groupType'], string> = {
  regular: 'Standard',
  abitur: 'Abitur',
};
