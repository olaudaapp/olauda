import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { SessionInfo } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AdminUser } from '@/modules/admin/types';
import {
  adminKeys,
  adminUserSessionsQuery,
} from '@/modules/admin/utils/adminQueries';
import { sessionDevice } from '@/modules/account/utils/sessions';

/** The devices an account is signed in on, each one signed out on request. */
export function useAdminUserSessions(user: MaybeRefOrGetter<AdminUser>) {
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  const query = useQuery(
    computed(() => adminUserSessionsQuery(toValue(user).id)),
  );

  const sessions = computed(() => query.data.value ?? []);

  const signOut = useMutation({
    mutationFn: ({
      userId,
      session,
    }: {
      userId: string;
      session: SessionInfo;
    }) =>
      unwrap(
        api.DELETE('/admin/users/{id}/sessions/{session_id}', {
          params: { path: { id: userId, session_id: session.familyId } },
        }),
      ),
    onError: (error) =>
      toast.error(
        apiErrorMessage(error, t('admin.users.errors.sign_out_device')),
      ),
    onSettled: (_, __, { userId }) =>
      queryClient.invalidateQueries({
        queryKey: adminKeys.userSessions(userId),
      }),
  });

  const signingOutId = computed(() =>
    signOut.isPending.value
      ? (signOut.variables.value?.session.familyId ?? null)
      : null,
  );

  async function signOutSession(session: SessionInfo) {
    const target = toValue(user);
    const device = { ...sessionDevice(session, t), email: target.email };
    const isConfirmed = await confirmModal.ask({
      title: t('account.sessions.confirm_sign_out.title'),
      content: device.isApp
        ? t('admin.users.confirm_sign_out_device.description_app', device)
        : t('admin.users.confirm_sign_out_device.description', device),
      submitText: t('auth.actions.sign_out'),
      danger: true,
    });
    if (isConfirmed) signOut.mutate({ userId: target.id, session });
  }

  return {
    sessions,
    loading: query.isPending,
    loadFailed: query.isError,
    reload: () => void query.refetch(),
    signingOutId,
    signOutSession,
  };
}
