import { shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type { Upload } from '@/api/files';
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

  /**
   * The latest upload changed after a new note's form opened with it, such
   * as one whose turn was reverted; the form swaps it for its own copy.
   */
  const replacedFile = shallowRef<Upload | null>(null);

  function replaceFile(updated: Upload) {
    replacedFile.value = updated;
  }

  return { ...modal, openNew, openEdit, replacedFile, replaceFile };
});
