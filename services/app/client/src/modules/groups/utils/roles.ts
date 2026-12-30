import type { GlobalRole, MemberRole } from '@/modules/groups/types';

/** The translation keys of what the roles are called. */
export const ROLE_LABELS: Record<MemberRole | GlobalRole, string> = {
  owner: 'groups.roles.owner',
  admin: 'groups.roles.admin',
  moderator: 'groups.roles.moderator',
  user: 'groups.roles.member',
  superadmin: 'groups.roles.superadmin',
};
