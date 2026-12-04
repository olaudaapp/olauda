import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { importScheduleFromImage } from '@/api/files';
import type { ImportedScheduleDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { shrinkImage } from '@/modules/tasks/utils/imageConversion';
import { uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';

const BYTES_PER_MB = 1024 * 1024;

/** Opens the OS image picker for a single timetable photo or screenshot. */
function pickScheduleImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Picks a timetable image, shrinks it to the server's image limit, and extracts
 * lessons matched against the group's existing subjects.
 */
export function useScheduleImageImport(groupId: string) {
  const { t } = useI18n();
  const toast = useToast();
  const { data: limits } = useQuery(uploadLimitsQuery());
  const importing = ref(false);

  async function importFromImage(): Promise<ImportedScheduleDto | null> {
    if (importing.value) return null;
    const picked = await pickScheduleImage();
    if (!picked) return null;

    importing.value = true;
    const progressToast = toast.progress(t('schedule.import.reading'), 1);
    try {
      const prepared = await shrinkImage(
        picked,
        limits.value?.maxImageDimension,
      );
      const maxBytes = limits.value?.maxFileBytes;
      if (maxBytes && prepared.size > maxBytes) {
        progressToast.settle(
          t('tasks.errors.file_too_large', {
            name: picked.name,
            max: maxBytes / BYTES_PER_MB,
          }),
          { type: 'error' },
        );
        return null;
      }

      const result = await importScheduleFromImage(
        groupId,
        prepared,
        picked.name,
      );
      progressToast.dismiss();
      return result;
    } catch (error) {
      const code = apiErrorCode(error);
      const message =
        code === 'UNSUPPORTED_FILE'
          ? t('schedule.errors.import_unsupported')
          : code === 'GEMINI_NOT_CONFIGURED'
            ? t('schedule.errors.import_unavailable')
            : apiErrorMessage(error, t('schedule.errors.import_image'));
      progressToast.settle(message, { type: 'error' });
      return null;
    } finally {
      importing.value = false;
    }
  }

  return {
    importing,
    importFromImage,
  };
}
