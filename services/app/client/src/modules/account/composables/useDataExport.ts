import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage, isReauthDeclined } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { opensFilesNatively, shareBlob } from '@/common/utils/nativeFiles';

// Mirrors the server's name; Content-Disposition is not exposed cross-origin.
function exportFileName(): string {
  return `olauda-export-${new Date().toISOString().slice(0, 10)}.zip`;
}

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Firefox starts the download after the click handler; revoking right away
  // would cancel it.
  setTimeout(() => URL.revokeObjectURL(url));
}

/**
 * Requests the user's export archive and saves it: as a download, or in the
 * iOS app wherever the share sheet puts it.
 */
export async function downloadDataExportArchive(): Promise<void> {
  const archive = await unwrap(
    api.GET('/user/data-export', { parseAs: 'blob' }),
  );
  if (opensFilesNatively) await shareBlob(archive, exportFileName());
  else saveFile(archive, exportFileName());
}

/** Downloads everything stored about the user (Art. 15 and 20 GDPR). */
export function useDataExport() {
  const { t } = useI18n();
  const toast = useToast();
  const exporting = ref(false);

  async function downloadDataExport() {
    if (exporting.value) return;
    exporting.value = true;
    try {
      await downloadDataExportArchive();
    } catch (e: unknown) {
      if (isReauthDeclined(e)) return;
      toast.error(apiErrorMessage(e, t('account.errors.export_data')));
    } finally {
      exporting.value = false;
    }
  }

  return { exporting, downloadDataExport };
}
