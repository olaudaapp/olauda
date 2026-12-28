import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, effectScope, type EffectScope } from 'vue';
import type { RouteLocationNamedRaw } from 'vue-router';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { useSharing } from './useSharing';

const api = vi.hoisted(() => ({
  GET: vi.fn(),
  POST: vi.fn(),
  DELETE: vi.fn(),
}));
const shareLink = vi.hoisted(() =>
  vi.fn<(link: RouteLocationNamedRaw) => Promise<boolean>>(),
);
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
const group = vi.hoisted(() => ({ effectivePermissions: [] as string[] }));

vi.mock('@/api/client', () => ({
  default: api,
  unwrap: (pending: Promise<unknown>) => pending,
}));
vi.mock('@/api/errors', () => ({
  apiErrorMessage: (_: unknown, fallback: string) => fallback,
}));
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock('@/common/composables/useToast', () => ({ useToast: () => toast }));
vi.mock('@/common/composables/useShareLink', () => ({
  useShareLink: () => ({ shareLink }),
}));
vi.mock('@/common/composables/useAbsoluteUrl', () => ({
  useAbsoluteUrl: () => ({ absoluteUrl: (to: unknown) => to }),
}));
vi.mock('@/shell/stores/useConfirmModal', () => ({
  useConfirmModal: () => ({}),
}));
vi.mock('@/modules/groups/composables/useGroups', () => ({
  useGroups: () => ({ findGroup: () => group }),
}));

const NOTE = {
  name: 'group-note',
  params: { groupId: 'group-1', noteId: 'note-1' },
};
let scope: EffectScope;

function shareNote(): Promise<void> {
  const app = createApp({});
  app.use(VueQueryPlugin);
  scope = effectScope();
  const { share } = scope.run(() =>
    app.runWithContext(() => useSharing('group-1')),
  )!;
  return share({ kind: 'note', id: 'note-1' });
}

const sentToken = () => shareLink.mock.calls[0]![0].query?.share;

describe('sharing outside the group', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    group.effectivePermissions = ['share_outside'];
    api.GET.mockResolvedValue({ taskIds: [], noteIds: [] });
    api.POST.mockResolvedValue(undefined);
    api.DELETE.mockResolvedValue(undefined);
    shareLink.mockResolvedValue(true);
  });

  afterEach(() => scope.stop());

  it('sends a link of its own without waiting for the server', () => {
    api.POST.mockReturnValue(new Promise(() => {}));
    void shareNote();

    expect(shareLink).toHaveBeenCalledExactlyOnceWith({
      ...NOTE,
      query: { share: expect.stringMatching(/^\w{12}$/) },
    });
    expect(api.POST).toHaveBeenCalledExactlyOnceWith(
      '/groups/{group_id}/notes/{id}/shares',
      {
        params: { path: { group_id: 'group-1', id: 'note-1' } },
        body: { token: sentToken() },
      },
    );
  });

  it('shares nothing when the share sheet is closed again', async () => {
    shareLink.mockResolvedValue(false);
    await shareNote();

    expect(api.DELETE).toHaveBeenCalledExactlyOnceWith(
      '/groups/{group_id}/shares/{token}',
      { params: { path: { group_id: 'group-1', token: sentToken() } } },
    );
  });

  it('says so when the link that went out only opens for members', async () => {
    api.POST.mockRejectedValue(new Error('offline'));
    await shareNote();

    expect(toast.error).toHaveBeenCalledExactlyOnceWith('shares.errors.share');
    expect(api.DELETE).not.toHaveBeenCalled();
  });

  it('sends the address for members where the group doesn’t allow more', async () => {
    group.effectivePermissions = ['create_notes'];
    await shareNote();

    expect(shareLink).toHaveBeenCalledExactlyOnceWith(NOTE);
    expect(api.POST).not.toHaveBeenCalled();
  });
});
