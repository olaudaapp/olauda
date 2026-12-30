import { computed, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { SessionInfo } from '@/api/schema';
import { toastError } from '@/api/toastError';
import { useToast } from '@/common/composables/useToast';
import { sessionDevice } from '@/modules/account/utils/sessions';
import type { AdminUser } from '@/modules/admin/types';
import {
  adminKeys,
  refreshAfterAction,
} from '@/modules/admin/utils/adminQueries';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

export type UserAction = 'ban' | 'unban' | 'reset_mfa' | 'sign_out' | 'delete';

interface ActionTexts {
  title: string;
  content: (email: string) => string;
  submitText: string;
  /** Missing for what gives something back. */
  danger?: boolean;
  error: string;
}

const TEXTS: Record<UserAction, ActionTexts> = {
  ban: {
    title: 'Ban User?',
    content: (email) =>
      `${email} is signed out on all devices and can’t sign in anymore.`,
    submitText: 'Ban',
    danger: true,
    error: 'Couldn’t ban the user.',
  },
  unban: {
    title: 'Unban User?',
    content: (email) => `${email} can sign in again.`,
    submitText: 'Unban',
    error: 'Couldn’t lift the ban.',
  },
  reset_mfa: {
    title: 'Reset Two-Factor Authentication?',
    content: (email) =>
      `The two-factor authentication and recovery codes of ${email} are removed. Do this only after making sure the request comes from this person. They’re notified by email.`,
    submitText: 'Reset',
    danger: true,
    error: 'Couldn’t reset two-factor authentication.',
  },
  sign_out: {
    title: 'Sign Out Everywhere?',
    content: (email) =>
      `${email} is signed out on all devices, and connected AI assistants lose their access. They can sign in again.`,
    submitText: 'Sign Out',
    danger: true,
    error: 'Couldn’t sign out the user.',
  },
  delete: {
    title: 'Delete User?',
    content: (email) =>
      `${email} and all associated data are permanently deleted.`,
    submitText: 'Delete',
    danger: true,
    error: 'Couldn’t delete the user.',
  },
};

function request(action: UserAction, id: string): Promise<unknown> {
  const params = { params: { path: { id } } };
  switch (action) {
    case 'ban':
      return unwrap(api.POST('/admin/users/{id}/ban', params));
    case 'unban':
      return unwrap(api.DELETE('/admin/users/{id}/ban', params));
    case 'reset_mfa':
      return unwrap(api.DELETE('/admin/users/{id}/mfa', params));
    case 'sign_out':
      return unwrap(api.DELETE('/admin/users/{id}/sessions', params));
    case 'delete':
      return unwrap(api.DELETE('/admin/users/{id}', params));
  }
}

/** What a superadmin can do about one account, each step confirmed first. */
export function useAdminUserActions(user: Readonly<Ref<AdminUser | null>>) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ action, id }: { action: UserAction; id: string }) =>
      request(action, id),
    onSuccess: (_, { action, id }) => {
      if (action !== 'delete') {
        return refreshAfterAction(
          queryClient,
          adminKeys.users(),
          adminKeys.stats(),
        );
      }
      // The page is left, so its account must not load again and show as gone.
      queryClient.removeQueries({ queryKey: adminKeys.user(id) });
      return refreshAfterAction(
        queryClient,
        adminKeys.users(),
        adminKeys.groups(),
        adminKeys.stats(),
        adminKeys.reports(),
      );
    },
  });

  const pendingAction = computed<UserAction | null>(() =>
    mutation.isPending.value
      ? (mutation.variables.value?.action ?? null)
      : null,
  );

  /** Asks, then runs the action; resolves whether it was carried out. */
  async function perform(action: UserAction): Promise<boolean> {
    const target = user.value;
    if (!target) return false;

    const { title, content, submitText, danger, error } = TEXTS[action];
    const confirmed = await confirmModal.ask({
      title,
      content: content(target.email),
      submitText,
      danger,
    });
    if (!confirmed) return false;

    try {
      await mutation.mutateAsync({ action, id: target.id });
    } catch (e) {
      toastError(e, error);
      return false;
    }
    // The page is left, so the user no longer sees the account go.
    if (action === 'delete') toast('User deleted.');
    return true;
  }

  const sessionEnd = useMutation({
    mutationFn: ({ id, session }: { id: string; session: SessionInfo }) =>
      unwrap(
        api.DELETE('/admin/users/{id}/sessions/{session_id}', {
          params: { path: { id, session_id: session.familyId } },
        }),
      ),
    onError: (error) => toastError(error, 'Couldn’t sign out the device.'),
    onSettled: (_, __, { id }) =>
      refreshAfterAction(queryClient, adminKeys.userSessions(id)),
  });

  async function endSession(session: SessionInfo) {
    const target = user.value;
    if (!target) return;

    const device = sessionDevice(session, t);
    const name = device.isApp ? 'The Olauda app' : device.browser;
    const confirmed = await confirmModal.ask({
      title: 'Sign Out Device?',
      content: `${name} on ${device.os} is signed out for ${target.email}.`,
      submitText: 'Sign Out',
      danger: true,
    });
    if (confirmed) sessionEnd.mutate({ id: target.id, session });
  }

  return {
    pendingAction,
    perform,
    endSession,
    endingSessionId: computed(() =>
      sessionEnd.isPending.value
        ? (sessionEnd.variables.value?.session.familyId ?? null)
        : null,
    ),
  };
}
