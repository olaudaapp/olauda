import { clientPlatform } from '@/api/platform';

/*
 * The iOS app opens files with the system (ios/App/App/FilesPlugin.swift):
 * in Quick Look, or in the share sheet, which also saves them. A web view has
 * no downloads of its own. Everywhere else a file is a link to download it.
 */

export interface RemoteFile {
  url: string;
  /** Shown and saved under; without one, the server's. */
  name?: string;
}

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FilesPlugin {
  preview(options: RemoteFile): Promise<void>;
  share(options: RemoteFile & { anchor?: Anchor }): Promise<void>;
  shareData(options: { data: string; name: string }): Promise<void>;
}

/** Whether files open with the system instead of downloading. */
export const opensFilesNatively = clientPlatform === 'ios';

let plugin: Promise<{ files: FilesPlugin }> | undefined;

// Held in an object: a promise resolved with the plugin itself would take it
// for a promise, as Capacitor answers any property with a method.
function loadPlugin(): Promise<{ files: FilesPlugin }> {
  plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({
    files: registerPlugin<FilesPlugin>('Files'),
  }));
  return plugin;
}

/** Shows the file in Quick Look; resolves once it is on screen. */
export async function previewFile(file: RemoteFile): Promise<void> {
  const { files } = await loadPlugin();
  await files.preview(file);
}

/**
 * Offers the file to the share sheet, which an iPad shows pointing at
 * `source`; resolves once it is on screen.
 */
export async function shareFile(
  file: RemoteFile,
  source?: Element | null,
): Promise<void> {
  const { files } = await loadPlugin();
  const box = source?.getBoundingClientRect();
  await files.share({
    ...file,
    anchor: box && {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
    },
  });
}

/** Offers a file the app holds itself to the share sheet. */
export async function shareBlob(blob: Blob, name: string): Promise<void> {
  const { files } = await loadPlugin();
  await files.shareData({ data: await base64Of(blob), name });
}

function base64Of(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable blob'));
    reader.readAsDataURL(blob);
  });
}
