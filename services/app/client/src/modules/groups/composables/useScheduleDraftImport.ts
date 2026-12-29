import type { MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { importedDraft } from '@/modules/groups/utils/importedSchedule';
import type { EditableScheduleDraft } from './useScheduleDraft';
import { useScheduleImageImport } from './useScheduleImageImport';

/** Reads an image of a schedule into a draft and tells what came of it. */
export function useScheduleDraftImport(
  groupId: MaybeRefOrGetter<string>,
  timetableId?: MaybeRefOrGetter<string | undefined>,
) {
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const { importing, importFromImage } = useScheduleImageImport(
    groupId,
    timetableId,
  );

  /**
   * What the picked image makes of a draft, or `null` when there is nothing to
   * go on with.
   */
  async function importDraft({
    lessons,
    abWeeks,
  }: EditableScheduleDraft): Promise<ReturnType<typeof importedDraft> | null> {
    if (lessons.value.length > 0) {
      const confirmed = await confirmModal.ask({
        title: t('schedule.import.confirm_replace.title'),
        content: t('schedule.import.confirm_replace.description'),
        submitText: t('schedule.actions.import_image'),
      });
      if (!confirmed) return null;
    }

    const result = await importFromImage();
    if (!result) return null;

    const count = result.lessons.length;
    const unmatched = result.unmatchedSubjects
      .map((name) => subjectLabel(name, t, te))
      .join(', ');
    if (count === 0) {
      toast(
        unmatched
          ? t('schedule.import.unmatched_only', { subjects: unmatched })
          : t('schedule.import.empty'),
      );
      return null;
    }

    if (unmatched) {
      toast(
        t(
          'schedule.import.loaded_with_unmatched',
          { count, subjects: unmatched },
          count,
        ),
      );
    } else if (result.createdSubjects.length > 0 || result.createdCourses > 0) {
      toast(t('schedule.import.loaded_with_subjects', count));
    } else {
      toast(t('schedule.import.loaded', count));
    }
    return importedDraft(result, abWeeks.value);
  }

  return { importing, importDraft };
}
