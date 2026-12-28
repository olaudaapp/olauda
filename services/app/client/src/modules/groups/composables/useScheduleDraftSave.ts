import { ref } from 'vue';
import {
  missingSubjectNames,
  withSubjectIds,
} from '@/modules/groups/utils/draftLessons';
import type { useGroupScheduleAdmin } from './useGroupScheduleAdmin';
import type { EditableScheduleDraft } from './useScheduleDraft';
import type { useSubjectAdmin } from './useSubjectAdmin';

/**
 * Saves a draft. The subjects its lessons name that the group does not have
 * yet are added first, so a draft given up on leaves none behind.
 */
export function useScheduleDraftSave(
  draft: EditableScheduleDraft,
  {
    subjects,
    createSubject,
  }: Pick<ReturnType<typeof useSubjectAdmin>, 'subjects' | 'createSubject'>,
  saveSchedule: ReturnType<typeof useGroupScheduleAdmin>['saveScheduleBatch'],
) {
  const saving = ref(false);

  async function addMissingSubjects() {
    const known = [...subjects.value];
    for (const name of missingSubjectNames(draft.lessons.value, known)) {
      const subject = await createSubject(name);
      if (!subject) return null;
      known.push(subject);
    }
    return known;
  }

  /** Whether the draft was saved; what went wrong is reported. */
  async function save(): Promise<boolean> {
    if (saving.value) return false;
    saving.value = true;
    try {
      const known = await addMissingSubjects();
      return (
        known !== null &&
        (await saveSchedule({
          lessons: withSubjectIds(draft.lessons.value, known),
          config: draft.config.value,
          schoolDays: draft.schoolDays.value,
          abWeeks: draft.abWeeks.value,
        }))
      );
    } finally {
      saving.value = false;
    }
  }

  return { saving, save };
}
