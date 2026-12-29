import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { BlockDuration, NetworkBlock } from '@/modules/admin/types';
import {
  adminKeys,
  networkBlocksQuery,
} from '@/modules/admin/utils/adminQueries';

export const BLOCK_DURATIONS: readonly BlockDuration[] = [
  'hour',
  'day',
  'week',
  'month',
  'permanent',
];

/**
 * The networks that may not sign in or up. Blocking an address the admin
 * signs in from is refused by the server, so nobody locks themselves out.
 */
export function useNetworkBlocks() {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const query = useQuery(networkBlocksQuery());

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.network_blocks.errors.load')),
  );

  // The anomalies mark blocked networks, so both reload.
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: adminKeys.security() });

  const blockMutation = useMutation({
    mutationFn: (body: { network: string; duration: BlockDuration }) =>
      unwrap(api.POST('/admin/network-blocks', { body })),
    onSuccess: invalidate,
    onError: (error) =>
      toast.error(
        apiErrorCode(error) === 'OWN_NETWORK'
          ? t('admin.network_blocks.errors.own_network')
          : apiErrorMessage(error, t('admin.network_blocks.errors.block')),
      ),
  });

  const unblockMutation = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/admin/network-blocks/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: invalidate,
    onError: (error) =>
      toastError(error, t('admin.network_blocks.errors.unblock')),
  });

  /** Resolves whether the network is blocked now. */
  async function block(network: string, duration: BlockDuration) {
    try {
      await blockMutation.mutateAsync({ network, duration });
      return true;
    } catch {
      return false;
    }
  }

  async function unblock(block: NetworkBlock) {
    const confirmed = await confirmModal.ask({
      title: t('admin.network_blocks.confirm_unblock.title'),
      content: t('admin.network_blocks.confirm_unblock.description', {
        network: block.network,
      }),
      submitText: t('admin.network_blocks.actions.unblock'),
    });
    if (confirmed) unblockMutation.mutate(block.id);
  }

  return {
    blocks: computed(() => query.data.value ?? []),
    loading: computed(() => query.isPending.value),
    failed: computed(() => query.isError.value && !query.data.value),
    load: () => void query.refetch(),
    blocking: computed(() => blockMutation.isPending.value),
    unblockingId: computed(() =>
      unblockMutation.isPending.value ? unblockMutation.variables.value : null,
    ),
    block,
    unblock,
  };
}
