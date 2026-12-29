import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { apiErrorCode, apiErrorMessage, isRateLimited } from '@/api/errors';
import { importScheduleFromImage } from '@/api/files';
import type { ImportedScheduleDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import { shrinkImage } from '@/modules/tasks/utils/imageConversion';
import { uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';

const BYTES_PER_MB = 1024 * 1024;

export interface ScheduleImportOptions {
  /** Skip progress and error toasts when the caller renders its own state. */
  silent?: boolean;
}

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
 * Picks or accepts a timetable image, shrinks it to the server's image limit,
 * and runs AI conversion to create missing subjects/courses and extract the
 * weekly schedule and daily times. What the image does not show comes from the
 * timetable being edited, or today's.
 */
export function useScheduleImageImport(
  groupId: MaybeRefOrGetter<string>,
  timetableId?: MaybeRefOrGetter<string | undefined>,
) {
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: limits } = useQuery(uploadLimitsQuery());
  const importing = ref(false);
  const lastError = ref('');

  async function importFile(
    file: File,
    options: ScheduleImportOptions = {},
  ): Promise<ImportedScheduleDto | null> {
    const id = toValue(groupId);
    if (!id || importing.value) return null;

    importing.value = true;
    lastError.value = '';
    const progressToast = options.silent
      ? null
      : toast.progress(t('schedule.import.reading'), 1);

    try {
      const prepared = await shrinkImage(file, limits.value?.maxImageDimension);
      const maxBytes = limits.value?.maxFileBytes;
      if (maxBytes && prepared.size > maxBytes) {
        const message = t('tasks.errors.file_too_large', {
          name: file.name,
          max: maxBytes / BYTES_PER_MB,
        });
        lastError.value = message;
        progressToast?.settle(message, { type: 'error' });
        return null;
      }

      const result = await importScheduleFromImage(
        id,
        prepared,
        file.name,
        toValue(timetableId),
      );
      if (result.createdSubjects.length > 0 || result.createdCourses > 0) {
        await queryClient.invalidateQueries({
          queryKey: groupKeys.topic(id, 'subjects'),
        });
      }
      progressToast?.dismiss();
      return result;
    } catch (error) {
      const code = apiErrorCode(error);
      const message = isRateLimited(error)
        ? t('schedule.errors.import_rate_limited')
        : code === 'UNSUPPORTED_FILE'
          ? t('schedule.errors.import_unsupported')
          : code === 'GEMINI_NOT_CONFIGURED'
            ? t('schedule.errors.import_unavailable')
            : apiErrorMessage(error, t('schedule.errors.import_image'));
      lastError.value = message;
      progressToast?.settle(message, { type: 'error' });
      return null;
    } finally {
      importing.value = false;
    }
  }

  async function importFromImage(
    options: ScheduleImportOptions = {},
  ): Promise<ImportedScheduleDto | null> {
    if (importing.value) return null;
    const picked = await pickScheduleImage();
    if (!picked) return null;
    return importFile(picked, options);
  }

  return {
    importing,
    lastError,
    importFile,
    importFromImage,
  };
}
