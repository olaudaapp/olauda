import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { StoredFile } from '@/api/files';
import { useToast } from '@/common/composables/useToast';
import { previewFile, shareFile } from '@/common/utils/nativeFiles';
import { downloadUrl } from '@/modules/tasks/utils/taskFiles';

/** Opening a stored file with the system and sharing it, in the iOS app. */
export function useNativeFile() {
  const { t } = useI18n();
  const toast = useToast();
  /** The file is on its way: it is downloaded before the system shows it. */
  const loading = ref(false);

  async function show(open: () => Promise<void>) {
    if (loading.value) return;
    loading.value = true;
    try {
      await open();
    } catch {
      toast.error(t('tasks.errors.open_file'));
    } finally {
      loading.value = false;
    }
  }

  const remoteFile = (file: StoredFile) => ({
    url: downloadUrl(file),
    name: file.name ?? undefined,
  });

  const open = (file: StoredFile) => show(() => previewFile(remoteFile(file)));
  const share = (file: StoredFile, source: Element | null) =>
    show(() => shareFile(remoteFile(file), source));

  return { loading, open, share };
}
