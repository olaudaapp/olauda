import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { UpdateAccessControlsDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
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
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (body: UpdateAccessControlsDto) =>
      unwrap(api.PATCH('/admin/access-controls', { body })),
    onSuccess: (saved) => {
      queryClient.setQueryData(adminKeys.accessControls(), saved);
    },
    onError: (error) =>
      toast.error(apiErrorMessage(error, t('admin.access.errors.save'))),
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
        title: t('admin.access.confirm_save_app_versions.title'),
        content: t('admin.access.confirm_save_app_versions.description'),
        submitText: t('common.actions.save'),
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
