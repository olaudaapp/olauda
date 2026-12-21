import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';
import type { Note, NotePrefill } from '@/modules/notes/types';

export interface NoteFormOptions {
  /** Opened from a page of the group, which already tells the group. */
  local?: boolean;
  /** Confirms creation with a toast when the new note isn't shown on screen. */
  confirm?: boolean;
  prefill?: NotePrefill;
}

interface NoteFormPayload {
  /** Fixed when the form opens, so navigating away cannot retarget it. */
  groupId: string;
  note: Note | null;
  local: boolean;
  confirm: boolean;
  prefill: NotePrefill;
}

export const useNoteFormModal = defineStore('note-form-modal', () => {
  const modal = useModalState<NoteFormPayload>();

  function openNew(
    groupId: string,
    { local = false, confirm = !local, prefill = {} }: NoteFormOptions = {},
  ) {
    modal.open({ groupId, note: null, local, confirm, prefill });
  }

  function openEdit(groupId: string, note: Note) {
    modal.open({
      groupId,
      note,
      local: true,
      confirm: false,
      prefill: {},
    });
  }

  function close() {
    modal.close();
    // The payload survives closing for the animation. Release the original files.
    if (modal.payload.value?.prefill.sharedFiles)
      modal.payload.value.prefill = {};
  }

  return { ...modal, openNew, openEdit, close };
});
