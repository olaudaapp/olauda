import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { uploadUserAvatar, type AvatarUpload } from '@/api/files';
import { useToast } from '@/common/composables/useToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/** Mirrors the server's `USER_NAME_MAX_CHARS`. */
export const USER_NAME_MAX_LENGTH = 50;

interface ProfileChanges {
  name?: string;
  /** `null` takes the picture away. */
  avatar?: AvatarUpload | null;
}

/** The name and picture every group shows the user with. */
export function useProfile() {
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const userStore = useUserStore();

  const profileSave = useMutation({
    mutationFn: ({ name, avatar }: ProfileChanges) =>
      unwrap(
        api.PATCH('/user/profile', {
          body: {
            name,
            avatarId: avatar === undefined ? undefined : (avatar?.id ?? null),
          },
        }),
      ),
    onSuccess: (_, { name, avatar }) => {
      userStore.updateUser({
        ...(name !== undefined && { username: name }),
        ...(avatar !== undefined && { avatarUrl: avatar?.url ?? null }),
      });
      // Members, tasks and notes of every group show who they are from.
      void queryClient.invalidateQueries({ queryKey: groupKeys.all });
    },
  });

  /** Whether the change was saved; a failure is reported with `errorText`. */
  async function save(
    changes: ProfileChanges,
    errorText: string,
  ): Promise<boolean> {
    try {
      await profileSave.mutateAsync(changes);
      return true;
    } catch (error) {
      toast.error(apiErrorMessage(error, errorText));
      return false;
    }
  }

  const avatarUpload = useMutation({ mutationFn: uploadUserAvatar });

  const saveName = (name: string) =>
    save({ name }, t('account.errors.save_name'));

  /** Rejects if the picture could not even be uploaded. */
  async function savePicture(image: Blob): Promise<void> {
    const avatar = await avatarUpload.mutateAsync(image);
    await save({ avatar }, t('account.errors.save_picture'));
  }

  const deletePicture = () =>
    save({ avatar: null }, t('account.errors.delete_picture'));

  return { saveName, savePicture, deletePicture };
}
