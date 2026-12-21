const OFFICE_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const OFFICE_EXTENSION = /\.(docx|pptx|xlsx)$/i;

/** What the file picker offers for a task. */
const ACCEPTED_FILE_TYPES = 'image/*,application/pdf,.docx,.pptx,.xlsx';

export const isImageFile = (file: File) => file.type.startsWith('image/');

/**
 * A first filter for files a task takes, by type and name; some systems leave
 * office files untyped. The server decides by the content.
 */
export function isAcceptedFile(file: File): boolean {
  return (
    isImageFile(file) ||
    file.type === 'application/pdf' ||
    OFFICE_TYPES.has(file.type) ||
    OFFICE_EXTENSION.test(file.name)
  );
}

/** Opens the system's file picker; resolves to nothing when it is cancelled. */
export function chooseFiles(source?: 'camera'): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (source === 'camera') {
      input.accept = 'image/*';
      input.capture = 'environment';
    } else {
      input.accept = ACCEPTED_FILE_TYPES;
      input.multiple = true;
    }
    input.oncancel = () => resolve([]);
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}
