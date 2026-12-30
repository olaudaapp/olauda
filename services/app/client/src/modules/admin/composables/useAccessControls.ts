import { computed } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AccessControlSwitch } from '@/modules/admin/types';
import {
  accessControlsQuery,
  adminKeys,
} from '@/modules/admin/utils/adminQueries';

/**
 * The switches that pause sign-ups or shut the platform down. A switch only
 * moves once the server saved it, so the page never shows a state that is not
 * in effect.
 */
export function useAccessControls() {
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const save = useMutation({
    mutationFn: ({ name, on }: { name: AccessControlSwitch; on: boolean }) =>
      unwrap(api.PATCH('/admin/access-controls', { body: { [name]: on } })),
    onSuccess: (saved) => {
      queryClient.setQueryData(adminKeys.accessControls(), saved);
    },
    onError: (error) => toastError(error, 'Couldn’t save the change.'),
  });

  /** Shutdown locks everyone else out at once, so turning it on asks first. */
  async function setSwitch(name: AccessControlSwitch, on: boolean) {
    if (save.isPending.value) return;

    if (name === 'shutdown' && on) {
      const confirmed = await confirmModal.ask({
        title: 'Turn On Shutdown?',
        content:
          'Everyone except superadmins loses access to Olauda right away and can neither sign in nor sign up.',
        submitText: 'Turn On',
        danger: true,
      });
      if (!confirmed) return;
    }

    save.mutate({ name, on });
  }

  return {
    query: useQuery(accessControlsQuery()),
    saving: computed(() => save.isPending.value),
    setSwitch,
  };
}
