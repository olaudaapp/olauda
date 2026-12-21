import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';

export const useGroupUploadModal = defineStore('group-upload-modal', () => {
  const modal = useModalState<{ groupId: string; files: File[] }>();
  function close() {
    modal.close();
    modal.payload.value = null;
  }
  return { ...modal, close };
});
