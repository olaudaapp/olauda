import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';
import type { Note, NotePrefill } from '@/modules/notes/types';

export interface NoteFormOptions {
  /** Opened from a page of the group, which already tells the group. */
  local?: boolean;
  prefill?: NotePrefill;
}

interface NoteFormPayload {
  /** Fixed when the form opens, so navigating away cannot retarget it. */
  groupId: string;
  note: Note | null;
  local: boolean;
  prefill: NotePrefill;
}

export const useNoteFormModal = defineStore('note-form-modal', () => {
  const modal = useModalState<NoteFormPayload>();

  function openNew(
    groupId: string,
    { local = false, prefill = {} }: NoteFormOptions = {},
  ) {
    modal.open({ groupId, note: null, local, prefill });
  }

  function openEdit(groupId: string, note: Note) {
    modal.open({ groupId, note, local: true, prefill: {} });
  }

  return { ...modal, openNew, openEdit };
});
