import type { MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { ScheduleDraft } from '@/modules/groups/types';
import { importedDraft } from '@/modules/groups/utils/importedSchedule';
import { useScheduleImageImport } from './useScheduleImageImport';

/** Reads an image of a schedule into a draft and tells what came of it. */
export function useScheduleDraftImport(groupId: MaybeRefOrGetter<string>) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const { importing, importFromImage } = useScheduleImageImport(groupId);

  /** The picked image's schedule, or `null` when there is none to go on with. */
  async function importDraft(
    replacesLessons: boolean,
  ): Promise<ScheduleDraft | null> {
    if (replacesLessons) {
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
    const unmatched = result.unmatchedSubjects.join(', ');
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
    return importedDraft(result);
  }

  return { importing, importDraft };
}
