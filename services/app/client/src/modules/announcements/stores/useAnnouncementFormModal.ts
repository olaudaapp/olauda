import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';

export interface AnnouncementFormOptions {
  /** Opened from a page of the group, which already tells the group. */
  local?: boolean;
  /** Confirms publishing with a toast when the list isn't shown on screen. */
  confirm?: boolean;
}

export const useAnnouncementFormModal = defineStore(
  'announcement-form-modal',
  () => {
    const modal = useModalState<{
      groupId: string;
      local: boolean;
      confirm: boolean;
    }>();

    function openFor(
      groupId: string,
      { local = false, confirm = !local }: AnnouncementFormOptions = {},
    ) {
      modal.open({ groupId, local, confirm });
    }

    return { ...modal, openFor };
  },
);
