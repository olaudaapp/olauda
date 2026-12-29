import { useI18n } from 'vue-i18n';
import type { GroupMember, MemberRole } from '@/modules/groups/types';
import { ROLE_LABELS } from '@/modules/groups/utils/roles';

const MEMBER_ROLES: readonly MemberRole[] = [
  'user',
  'moderator',
  'admin',
  'owner',
];

export function isMemberRole(value: string): value is MemberRole {
  return (MEMBER_ROLES as readonly string[]).includes(value);
}

/** The role names and the roles a member's role can be changed to. */
export function useGroupMemberRoles() {
  const { t } = useI18n();

  const roleLabel = (role: MemberRole) => t(ROLE_LABELS[role]);

  function roleOptionsFor(member: GroupMember) {
    return MEMBER_ROLES.map((role) => ({
      label: roleLabel(role),
      value: role,
      disabled: role !== member.role && !member.assignableRoles.includes(role),
    }));
  }

  return { roleLabel, roleOptionsFor };
}
