import { computed, ref, watch } from 'vue';
import { whenever } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import {
  groupKeys,
  shownInviteQuery,
} from '@/modules/groups/utils/groupQueries';

/**
 * An invite link that lets one person join, created as soon as it is `shown`.
 * Once someone joined with it, the next one takes its place, so the code on
 * screen always lets the next person in.
 */
export function usePersonalInvite(groupId: string, shown: () => boolean) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const joined = ref(0);

  const creation = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/groups/{group_id}/invites', {
          params: { path: { group_id: groupId } },
        }),
      ),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: groupKeys.invites(groupId),
      }),
  });
  const token = computed(() => creation.data.value?.token ?? null);

  whenever(
    () => shown() && creation.isIdle.value,
    () => creation.mutate(),
    { immediate: true },
  );

  const preview = useQuery(
    computed(() => ({
      ...shownInviteQuery(groupId, token.value ?? ''),
      enabled: shown() && token.value !== null,
    })),
  );
  // Only a link that opened before was used. One that never did, as in a
  // banned group, must not be replaced over and over.
  watch(preview.data, (current, previous) => {
    if (current !== null || !previous) return;
    joined.value += 1;
    creation.mutate();
  });

  return {
    token,
    /** How many people joined while the links were on screen. */
    joined,
    error: computed(() =>
      creation.error.value
        ? apiErrorMessage(
            creation.error.value,
            t('groups.errors.new_invite_link'),
          )
        : null,
    ),
    createLink: () => creation.mutateAsync(),
  };
}
