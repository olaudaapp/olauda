import { ref } from 'vue';
import {
  missingSubjectNames,
  withSubjectIds,
} from '@/modules/groups/utils/draftLessons';
import type {
  SavedSchedule,
  useGroupScheduleAdmin,
} from './useGroupScheduleAdmin';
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
    const { lessons, saved } = draft;
    for (const name of missingSubjectNames(lessons.value, known, saved.value)) {
      const subject = await createSubject(name);
      if (!subject) return null;
      known.push(subject);
    }
    return known;
  }

  /** The id of the timetable it is saved in; null if it was not, which is reported. */
  async function save(
    target: Pick<SavedSchedule, 'timetableId' | 'startsOn' | 'revision'>,
  ): Promise<string | null> {
    if (saving.value) return null;
    saving.value = true;
    try {
      const known = await addMissingSubjects();
      return (
        known &&
        (await saveSchedule({
          ...target,
          lessons: withSubjectIds(
            draft.lessons.value,
            known,
            draft.saved.value,
          ),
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
