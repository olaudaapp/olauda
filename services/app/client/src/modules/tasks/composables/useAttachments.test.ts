import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Attachment } from '@/modules/tasks/types';
import { useAttachments } from './useAttachments';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/common/composables/useToast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/common/utils/haptics', () => ({ haptic: vi.fn() }));
vi.mock('@/api/toastError', () => ({ toastError: vi.fn() }));

const file = (id: string) => ({ id, name: id }) as Attachment;
const task = { id: 't', attachments: [file('a'), file('b'), file('c')] };
const click = { clientX: 0, clientY: 0 } as MouseEvent;

const removeAttachment = vi.fn();
const reportAttachment = vi.fn();
let viewer: ReturnType<typeof useFileViewerModal>;

beforeEach(() => {
  setActivePinia(createPinia());
  viewer = useFileViewerModal();
  removeAttachment.mockReset().mockResolvedValue(true);
});

function open(index: number, holder = task) {
  const files = useAttachments<typeof task>({
    canAttachFiles: ref(true),
    uploadFiles: vi.fn(),
    removeAttachment,
    reportAttachment,
  });
  files.openFile(holder, index);
  return files;
}

/** Deletes the file on show through the viewer's own menu. */
async function deleteShown(files: ReturnType<typeof open>, index: number) {
  viewer.payload!.menu!(click, index);
  await files.deleteFile();
}

const shown = () => viewer.payload?.files.map(({ id }) => id);

describe('deleting a file the viewer shows', () => {
  it('hands the viewer what is left, one deletion after another', async () => {
    const files = open(1);

    await deleteShown(files, 1);
    expect(shown()).toEqual(['a', 'c']);

    await deleteShown(files, 1);
    expect(removeAttachment).toHaveBeenLastCalledWith('t', 'c');
    expect(shown()).toEqual(['a']);
    expect(viewer.isOpen).toBe(true);
  });

  it('closes the viewer with the last file', async () => {
    const files = open(0, { id: 't', attachments: [file('a')] });

    await deleteShown(files, 0);

    expect(viewer.isOpen).toBe(false);
  });

  it('changes nothing when the file stays', async () => {
    removeAttachment.mockResolvedValue(false);
    const files = open(0);

    await deleteShown(files, 0);

    expect(shown()).toEqual(['a', 'b', 'c']);
  });

  it('leaves a closed viewer closed', async () => {
    const files = open(0);
    viewer.close();

    files.openFileMenu(click, task, task.attachments[0]!);
    await files.deleteFile();

    expect(viewer.isOpen).toBe(false);
  });
});

describe('reporting a file the viewer shows', () => {
  it('reports only that file and leaves the viewer as it is', async () => {
    const files = open(1);

    viewer.payload!.menu!(click, 1);
    files.reportFile();
    expect(files.fileMenu.visible).toBe(false);
    expect(files.reportDialog.isOpen.value).toBe(true);

    files.reportDialog.category.value = 'personal_info';
    await files.reportDialog.submit();

    expect(reportAttachment).toHaveBeenCalledExactlyOnceWith('t', 'b', {
      category: 'personal_info',
      reason: '',
    });
    expect(shown()).toEqual(['a', 'b', 'c']);
    expect(viewer.isOpen).toBe(true);
  });
});
