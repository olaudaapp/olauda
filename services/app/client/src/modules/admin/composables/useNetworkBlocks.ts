import { computed } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { BlockDuration, NetworkBlock } from '@/modules/admin/types';
import {
  adminKeys,
  networkBlocksQuery,
  refreshAfterAction,
} from '@/modules/admin/utils/adminQueries';
import { formatNetwork } from '@/modules/admin/utils/format';

/**
 * The networks that may not sign in or up. Blocking an address the superadmin
 * signs in from is refused by the server, so nobody locks themselves out.
 */
export function useNetworkBlocks() {
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  // The anomalies mark blocked networks, so both reload.
  const refresh = () => refreshAfterAction(queryClient, adminKeys.security());

  const blocking = useMutation({
    mutationFn: (body: { network: string; duration: BlockDuration }) =>
      unwrap(api.POST('/admin/network-blocks', { body })),
    onSuccess: refresh,
  });

  const unblocking = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/admin/network-blocks/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: refresh,
    onError: (error) => toastError(error, 'Couldn’t unblock the network.'),
  });

  /** Resolves what kept the network from being blocked, or null once it is. */
  async function block(
    network: string,
    duration: BlockDuration,
  ): Promise<string | null> {
    try {
      await blocking.mutateAsync({ network, duration });
      return null;
    } catch (error) {
      return apiErrorCode(error) === 'OWN_NETWORK'
        ? 'You’re signed in from this network. Blocking it would lock you out.'
        : apiErrorMessage(error, 'Couldn’t block the network.');
    }
  }

  async function unblock({ id, network }: NetworkBlock) {
    const confirmed = await confirmModal.ask({
      title: 'Unblock Network?',
      content: `${formatNetwork(network)} can sign in and sign up again.`,
      submitText: 'Unblock',
    });
    if (confirmed) unblocking.mutate(id);
  }

  return {
    query: useQuery(networkBlocksQuery()),
    blocking: blocking.isPending,
    unblockingId: computed(() =>
      unblocking.isPending.value ? unblocking.variables.value : null,
    ),
    block,
    unblock,
  };
}
