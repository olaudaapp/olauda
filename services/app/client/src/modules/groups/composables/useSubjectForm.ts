import { ref, shallowRef, watch } from 'vue';
import {
  defaultSubjectCategory,
  normalizeSubjectCategory,
} from '@/modules/courses/types';
import type { AdminSubject } from '@/modules/groups/types';
import { useGroups } from './useGroups';
import { useSubjectNamePicker } from './useSubjectNamePicker';

/** What a subject is made of while it is edited: its name, category and Dalton. */
export function useSubjectForm() {
  const { activeGroupType } = useGroups();

  const edited = shallowRef<AdminSubject | null>(null);
  const namePicker = useSubjectNamePicker(activeGroupType);
  const category = ref(defaultSubjectCategory(activeGroupType.value));
  const isDalton = ref(false);

  // A group that switched its type keeps subjects categorised for the old one
  // until they are saved again; the form offers the closest current category.
  function setCategory(value: string) {
    category.value = normalizeSubjectCategory(value, activeGroupType.value);
  }

  // The type can be switched in another tab while the form stays open.
  watch(activeGroupType, () =>
    setCategory(edited.value?.category ?? category.value),
  );

  function load(subject: AdminSubject) {
    edited.value = subject;
    namePicker.load(subject.name);
    setCategory(subject.category);
    isDalton.value = subject.isDalton;
  }

  /**
   * Takes over what was saved since the subject was loaded, and keeps what was
   * edited here. Another subject replaces everything.
   */
  function refresh(subject: AdminSubject) {
    const before = edited.value;
    if (before?.id !== subject.id) {
      load(subject);
      return;
    }
    edited.value = subject;
    if (
      subject.name !== before.name &&
      namePicker.storedName.value === before.name
    ) {
      namePicker.load(subject.name);
    }
    if (
      category.value ===
      normalizeSubjectCategory(before.category, activeGroupType.value)
    ) {
      setCategory(subject.category);
    }
    if (isDalton.value === before.isDalton) isDalton.value = subject.isDalton;
  }

  function reset() {
    edited.value = null;
    namePicker.reset();
    category.value = defaultSubjectCategory(activeGroupType.value);
    isDalton.value = false;
  }

  return { namePicker, category, setCategory, isDalton, load, refresh, reset };
}

export type SubjectForm = ReturnType<typeof useSubjectForm>;
