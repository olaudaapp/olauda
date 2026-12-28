import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, effectScope, ref, type EffectScope } from 'vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import type { Upload } from '@/api/files';
import { useAttachmentUpload } from './useAttachmentUpload';

const files = vi.hoisted(() => ({
  uploadTaskFile: vi.fn(),
  uploadFilesForDraft: vi.fn(),
  revertUploadRotation: vi.fn(),
}));
vi.mock('@/api/files', () => files);
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/api/errors', () => ({
  apiErrorCode: () => undefined,
  apiErrorMessage: (_: unknown, fallback: string) => fallback,
}));
vi.mock('@/common/composables/useToast', () => ({
  useToast: () =>
    Object.assign(vi.fn(), {
      error: vi.fn(),
      progress: () => ({
        increment: vi.fn(),
        dismiss: vi.fn(),
        settle: vi.fn(),
      }),
    }),
}));
const confirmModal = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock('@/shell/stores/useConfirmModal', () => ({
  useConfirmModal: () => confirmModal,
}));
vi.mock('@/modules/account/stores/useUserStore', () => ({
  useUserStore: () => ({ user: { id: 'me' }, isSuperadmin: false }),
}));
vi.mock('@/modules/groups/composables/useGroups', () => ({
  useGroups: () => ({ usesAiProcessing: (id: string) => id === 'with-ai' }),
}));
vi.mock('@/modules/tasks/utils/taskQueries', () => ({
  uploadLimitsQuery: () => ({
    queryKey: ['limits'],
    queryFn: () => Promise.resolve(null),
  }),
}));

const upload = { id: 'asset' } as Upload;
const worksheet = new File(['x'], 'worksheet.pdf', { type: 'application/pdf' });

let scope: EffectScope;

beforeEach(() => {
  scope = effectScope();
  files.uploadTaskFile.mockResolvedValue(upload);
  files.uploadFilesForDraft.mockResolvedValue({
    files: [upload],
    draft: { kind: 'note', title: 'Cells' },
  });
});

afterEach(() => {
  scope.stop();
  vi.clearAllMocks();
});

const detach = vi.fn();

function uploadsOf(groupId: string) {
  const app = createApp({});
  app.use(VueQueryPlugin, { queryClient: new QueryClient() });
  return app.runWithContext(() =>
    scope.run(() =>
      useAttachmentUpload(ref(groupId), {
        attach: vi.fn(),
        detach,
        invalidate: vi.fn(),
        quotaMessages: {
          own: { reached: '', exceeded: '' },
          total: { reached: '', exceeded: '' },
        },
      }),
    ),
  )!;
}

const uploadTo = (groupId: string, apply: () => void) =>
  uploadsOf(groupId).uploadFiles([worksheet], {
    draft: { kind: 'note', today: '2026-12-21', apply },
    quota: () => undefined,
    held: [],
  });

it('drafts from the files where the group uses AI processing', async () => {
  const apply = vi.fn();
  expect(await uploadTo('with-ai', apply)).toEqual([upload]);
  expect(apply).toHaveBeenCalledOnce();
  expect(files.uploadTaskFile).not.toHaveBeenCalled();
});

it('only stores the files where the group does without it', async () => {
  const apply = vi.fn();
  expect(await uploadTo('without-ai', apply)).toEqual([upload]);
  expect(files.uploadTaskFile).toHaveBeenCalledWith('without-ai', worksheet);
  expect(files.uploadFilesForDraft).not.toHaveBeenCalled();
  expect(apply).not.toHaveBeenCalled();
});

it('deletes a file only once that is confirmed', async () => {
  const { removeAttachment, removingId } = uploadsOf('with-ai');

  confirmModal.ask.mockResolvedValue(false);
  expect(await removeAttachment('task', 'file')).toBe(false);
  expect(detach).not.toHaveBeenCalled();

  confirmModal.ask.mockResolvedValue(true);
  detach.mockImplementation(() => {
    expect(removingId.value).toBe('file');
    return Promise.resolve();
  });
  expect(await removeAttachment('task', 'file')).toBe(true);
  expect(detach).toHaveBeenCalledWith('with-ai', 'task', 'file');
  expect(removingId.value).toBeNull();
});
