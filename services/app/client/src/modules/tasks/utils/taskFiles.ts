import type { StoredFile, StoredPdf } from '@/api/files';

/**
 * The PDF a file is read as: a PDF itself, or the one an office document was
 * converted to. `null` for images and for documents without one yet.
 */
export function readablePdf(file: StoredFile): StoredPdf | null {
  if (file.kind === 'pdf') return file;
  if (file.kind === 'document' && file.conversion.status === 'ready') {
    return file.conversion.pdf;
  }
  return null;
}

/** The file as it was stored, to save it on the device. */
export function downloadUrl(file: StoredFile): string {
  return file.kind === 'image' ? file.url : file.downloadUrl;
}

/** Only images zoom in the viewer; PDFs scroll page by page. */
export const isZoomable = (file: StoredFile | undefined) =>
  file?.kind === 'image';
