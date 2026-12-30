import { computed } from 'vue';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import type { UpdateAccessControlsDto } from '@/api/schema';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AccessControls, AppPlatform } from '@/modules/admin/types';
import { adminKeys } from '@/modules/admin/utils/adminQueries';
import { raisesMinimum } from '@/modules/admin/utils/appVersions';

/** A minimum per platform; `null` serves every version. */
export type MinimumAppVersions = Record<AppPlatform, string | null>;

const FIELDS = {
  ios: 'minIosVersion',
  android: 'minAndroidVersion',
} as const satisfies Record<AppPlatform, keyof UpdateAccessControlsDto>;

/**
 * The oldest iOS and Android app versions the API serves. Only the minimums
 * that changed are sent, so two admins editing different platforms never undo
 * each other.
 */
export function useMinimumAppVersions() {
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (body: UpdateAccessControlsDto) =>
      unwrap(api.PATCH('/admin/access-controls', { body })),
    onSuccess: (saved) => {
      queryClient.setQueryData(adminKeys.accessControls(), saved);
    },
    onError: (error) => toastError(error, 'Couldn’t save the change.'),
  });

  const saving = computed(() => mutation.isPending.value);

  /**
   * Saves the minimums that differ from `stored`. A raised minimum locks out
   * apps that work today, so it asks first. Resolves whether they are saved.
   */
  async function save(
    stored: AccessControls,
    next: MinimumAppVersions,
  ): Promise<boolean> {
    if (saving.value) return false;

    const previous: MinimumAppVersions = {
      ios: stored.minIosVersion ?? null,
      android: stored.minAndroidVersion ?? null,
    };
    const changed = (Object.keys(FIELDS) as AppPlatform[]).filter(
      (platform) => next[platform] !== previous[platform],
    );
    if (!changed.length) return true;

    if (changed.some((p) => raisesMinimum(previous[p], next[p]))) {
      const confirmed = await confirmModal.ask({
        title: 'Save Minimum Versions?',
        content:
          'Apps older than the new minimum stop working right away until they’re updated. Make sure this version is available in the store.',
        submitText: 'Save',
        danger: true,
      });
      if (!confirmed) return false;
    }

    const body: UpdateAccessControlsDto = Object.fromEntries(
      changed.map((platform) => [FIELDS[platform], next[platform]]),
    );
    try {
      await mutation.mutateAsync(body);
      return true;
    } catch {
      return false;
    }
  }

  return { saving, save };
}
