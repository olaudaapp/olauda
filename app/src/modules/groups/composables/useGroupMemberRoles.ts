import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GroupMember, MemberRole } from '@/modules/groups/types';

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

  const roleLabels = computed<Record<MemberRole, string>>(() => ({
    owner: t('common.roles.owner'),
    admin: t('common.roles.admin'),
    moderator: t('common.roles.moderator'),
    user: t('common.roles.member'),
  }));

  function roleOptionsFor(member: GroupMember) {
    return MEMBER_ROLES.map((role) => ({
      label: roleLabels.value[role],
      value: role,
      disabled: role !== member.role && !member.assignableRoles.includes(role),
    }));
  }

  return { roleLabels, roleOptionsFor };
}
