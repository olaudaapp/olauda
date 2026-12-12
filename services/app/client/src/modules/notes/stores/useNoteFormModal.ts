import { shallowRef } from 'vue';
import { defineStore } from 'pinia';
import type { Upload } from '@/api/files';
import { useModalState } from '@/common/composables/useModalState';
import type { Note, NotePrefill } from '@/modules/notes/types';

export interface NoteFormOptions {
  /** Opened from a page of the group, which already tells the group. */
  local?: boolean;
  /** Confirms creation with a toast when the new note isn't shown on screen. */
  confirm?: boolean;
  prefill?: NotePrefill;
  /** Files picked before opening the form, uploaded right away. */
  files?: File[];
}

interface NoteFormPayload {
  /** Fixed when the form opens, so navigating away cannot retarget it. */
  groupId: string;
  note: Note | null;
  local: boolean;
  confirm: boolean;
  prefill: NotePrefill;
  files: File[];
}

export const useNoteFormModal = defineStore('note-form-modal', () => {
  const modal = useModalState<NoteFormPayload>();

  function openNew(
    groupId: string,
    {
      local = false,
      confirm = !local,
      prefill = {},
      files = [],
    }: NoteFormOptions = {},
  ) {
    modal.open({ groupId, note: null, local, confirm, prefill, files });
  }

  function openEdit(groupId: string, note: Note) {
    modal.open({
      groupId,
      note,
      local: true,
      confirm: false,
      prefill: {},
      files: [],
    });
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
