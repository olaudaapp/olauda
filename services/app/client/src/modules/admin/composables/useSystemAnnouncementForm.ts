import { reactive, ref, watch } from 'vue';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import {
  draftFrom,
  toSaveRequest,
  type DraftError,
  type DraftField,
} from '@/modules/admin/utils/systemAnnouncementDraft';
import type {
  AdminSystemAnnouncement,
  SaveSystemAnnouncementRequest,
} from '@/modules/admin/types';
import { refreshSystemAnnouncements } from '@/modules/admin/utils/adminQueries';

const DRAFT_ERRORS: Record<DraftError, string> = {
  text_missing: 'Enter the announcement.',
  date_missing: 'Enter a date and time.',
  start_in_past: 'Choose a start in the future.',
  end_before_start: 'Choose an end after the start.',
};

/** Posts a new announcement, or reschedules `announcement` when given. */
export function useSystemAnnouncementForm(
  announcement: AdminSystemAnnouncement | null,
) {
  const queryClient = useQueryClient();

  const draft = reactive(draftFrom(announcement, new Date()));
  const fieldErrors = ref<Partial<Record<DraftField, string>>>({});
  const submitError = ref('');

  // Only one field shows an error at a time, and the end can be wrong because
  // of the start, so any edit ends it; submitting checks again.
  watch(draft, () => {
    fieldErrors.value = {};
  });

  const save = useMutation({
    mutationFn: (body: SaveSystemAnnouncementRequest) =>
      announcement
        ? unwrap(
            api.PUT('/admin/system-announcements/{id}', {
              params: { path: { id: announcement.id } },
              body,
            }),
          )
        : unwrap(api.POST('/admin/system-announcements', { body })),
    onSuccess: () => refreshSystemAnnouncements(queryClient),
  });

  /** Resolves whether the announcement was saved. */
  async function submit(): Promise<boolean> {
    fieldErrors.value = {};
    submitError.value = '';

    const result = toSaveRequest(draft, new Date());
    if (!result.ok) {
      fieldErrors.value = { [result.field]: DRAFT_ERRORS[result.error] };
      return false;
    }

    try {
      await save.mutateAsync(result.request);
      return true;
    } catch (e) {
      submitError.value = apiErrorMessage(e, 'Couldn’t save the announcement.');
      return false;
    }
  }

  return {
    draft,
    fieldErrors,
    submitError,
    submitting: save.isPending,
    submit,
  };
}
