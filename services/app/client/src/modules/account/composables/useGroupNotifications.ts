import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import { useGroups } from '@/modules/groups/composables/useGroups';

interface GroupNotificationsChange {
  groupId: string;
  notifications: boolean;
}

/** Whether the member gets a group's notifications, shown changed at once. */
export function useGroupNotifications() {
  const { t } = useI18n();
  const { findGroup, setNotifications } = useGroups();

  const save = useMutation({
    mutationFn: ({ groupId, notifications }: GroupNotificationsChange) =>
      unwrap(
        api.PATCH('/groups/{group_id}/me/notifications', {
          params: { path: { group_id: groupId } },
          body: { notifications },
        }),
      ),
    onMutate: ({ groupId, notifications }) => {
      const previous = findGroup(groupId)?.notifications;
      setNotifications(groupId, notifications);
      return { previous };
    },
    onError: (err, { groupId }, context) => {
      if (context?.previous !== undefined) {
        setNotifications(groupId, context.previous);
      }
      toastError(err, t('account.errors.save_setting'));
    },
  });

  function setGroupNotifications(groupId: string, notifications: boolean) {
    save.mutate({ groupId, notifications });
  }

  return { setGroupNotifications };
}
