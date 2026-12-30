import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AdminSystemAnnouncement } from '@/modules/admin/types';
import {
  adminSystemAnnouncementsQuery,
  refreshSystemAnnouncements,
} from '@/modules/admin/utils/adminQueries';

export function useAdminAnnouncements() {
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const deletion = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/admin/system-announcements/{id}', {
          params: { path: { id } },
        }),
      ),
    onSuccess: () => refreshSystemAnnouncements(queryClient),
    onError: (error) => toastError(error, 'Couldn’t delete the announcement.'),
  });

  async function remove({ id, status }: AdminSystemAnnouncement) {
    const confirmed = await confirmModal.ask({
      title: 'Delete Announcement?',
      content:
        status === 'active'
          ? 'The announcement disappears for every user right away.'
          : 'The announcement isn’t published.',
      submitText: 'Delete',
      danger: true,
    });
    if (confirmed) deletion.mutate(id);
  }

  return { query: useQuery(adminSystemAnnouncementsQuery()), remove };
}
