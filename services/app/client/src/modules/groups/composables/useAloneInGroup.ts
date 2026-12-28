import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useQuery } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { groupMembersQuery } from '@/modules/groups/utils/groupQueries';
import { useGroups } from './useGroups';

/** Whether the user is the only one in the group so far. */
export function useAloneInGroup(groupId: string) {
  const { user } = storeToRefs(useUserStore());
  const { findGroup } = useGroups();

  // An owner cannot leave, so nobody else is ever alone in a group and has to
  // load its members for this.
  const members = useQuery(
    computed(() => ({
      ...groupMembersQuery(groupId),
      enabled: !!user.value && findGroup(groupId)?.ownerId === user.value.id,
    })),
  );

  return {
    isAlone: computed(() => members.data.value?.length === 1),
    checkingAlone: members.isLoading,
  };
}
