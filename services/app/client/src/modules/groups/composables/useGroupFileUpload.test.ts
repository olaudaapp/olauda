import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { useGroupFileUpload } from './useGroupFileUpload';

const { post, upload, settle } = vi.hoisted(() => ({
  post: vi.fn(),
  upload: vi.fn(),
  settle: vi.fn(),
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/api/client', () => ({
  default: { POST: post },
  unwrap: (pending: Promise<unknown>) => pending,
}));
vi.mock('@/api/errors', () => ({
  apiErrorMessage: (_: unknown, fallback: string) => fallback,
}));
vi.mock('@tanstack/vue-query', () => ({
  useMutation: ({ mutationFn }: { mutationFn: unknown }) => ({
    mutateAsync: mutationFn,
  }),
}));
vi.mock('./useGroups', () => ({
  useGroups: () => ({
    findGroup: () => ({
      effectivePermissions: ['create_notes', 'create_items'],
    }),
    timeZoneOf: () => 'Europe/Berlin',
  }),
}));
vi.mock('@/common/composables/useToast', () => ({
  useToast: () => ({
    progress: () => ({ dismiss: vi.fn(), settle }),
    error: vi.fn(),
  }),
}));
vi.mock('@/modules/tasks/composables/useTaskFileUpload', () => ({
  TASK_ATTACHMENTS: {},
}));
vi.mock('@/modules/tasks/composables/useAttachmentUpload', () => ({
  useAttachmentUpload: () => ({ uploadFiles: upload, announceScans: vi.fn() }),
}));

const worksheet = new File(['worksheet'], 'worksheet.pdf', {
  type: 'application/pdf',
});
const picture = new File(['photo'], 'board.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  upload.mockResolvedValue([{ id: 'pdf' }, { id: 'image' }]);
});

describe('uploading related files', () => {
  it('keeps the original group, file order and updated picture through review', async () => {
    const group = ref('first');
    const flow = useGroupFileUpload(group);
    const turned = { id: 'image', url: 'upright' };
    post.mockResolvedValueOnce({
      kind: 'assignment',
      title: 'Page 32',
      type: 'homework',
      turnedFiles: [turned],
    });
    await flow.uploadFiles({
      pick: () => {
        group.value = 'second';
        return Promise.resolve([worksheet, picture]);
      },
    });
    expect(post).toHaveBeenCalledWith('/groups/{group_id}/uploads/draft', {
      params: { path: { group_id: 'first' } },
      body: { attachmentIds: ['pdf', 'image'], today: expect.any(String) },
    });
    const form = useTaskFormModal();
    expect(form.isOpen).toBe(false);
    useGroupUploadModal().payload?.choose('assignment');
    expect(form.payload).toMatchObject({
      groupId: 'first',
      category: 'assignment',
      prefill: { title: 'Page 32', type: 'homework' },
    });
    expect(form.payload?.prefill.files?.value).toEqual([{ id: 'pdf' }, turned]);
    expect(form.payload?.prefill).not.toHaveProperty('description');
  });

  it('can correct an assignment to class notes without uploading again', async () => {
    post.mockResolvedValueOnce({
      kind: 'assignment',
      title: 'Algebra',
      turnedFiles: [],
    });
    await useGroupFileUpload('group').uploadFiles({
      pick: () => Promise.resolve([worksheet, picture]),
    });
    useGroupUploadModal().payload?.choose('note');
    const note = useNoteFormModal().payload;
    expect(note?.prefill.files?.value).toHaveLength(2);
    expect(note?.prefill.title).toBe('Algebra');
    expect(note?.prefill.content).toBeUndefined();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(useTaskFormModal().isOpen).toBe(false);
  });

  it('preserves the files for manual entry if analysis fails', async () => {
    post.mockRejectedValueOnce(new Error());
    await useGroupFileUpload('group').uploadFiles({
      pick: () => Promise.resolve([worksheet, picture]),
    });
    expect(settle).toHaveBeenCalledWith('groups.errors.read_files', {
      type: 'error',
    });
    useGroupUploadModal().payload?.choose('exam');
    expect(useTaskFormModal().payload?.prefill.files?.value).toHaveLength(2);
  });

  it('does not upload a cancelled or oversized selection', async () => {
    const flow = useGroupFileUpload('group');
    await flow.uploadFiles({ pick: () => Promise.resolve([]) });
    await flow.uploadFiles({
      pick: () => Promise.resolve(Array<File>(13).fill(worksheet)),
    });
    expect(upload).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(flow.busy.value).toBe(false);
  });
});
