import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, ref } from 'vue';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { isNativeAction } from '@/shell/utils/nativeActions';
import { useNativeActions } from './useNativeActions';

const signedIn = ref(true);
const group = {
  id: 'class',
  effectivePermissions: ['create_notes', 'create_items'],
};
const groups = ref([group]);
const scan = vi.fn();
const error = vi.fn();
const translate = (key: string) => key;
vi.mock('vue-router', () => ({
  useRouter: () => ({ isReady: async () => {}, push: vi.fn() }),
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: translate }) }));
vi.mock('@/i18n', () => ({ default: { global: { t: (key: string) => key } } }));
vi.mock('@/common/composables/useToast', () => ({
  useToast: () => ({ error }),
}));
vi.mock('@/modules/auth/composables/useSession', () => ({
  useSession: () => ({ isLoggedIn: signedIn }),
}));
vi.mock('@/modules/groups/composables/useGroups', () => ({
  useGroups: () => ({
    contextGroupId: ref('class'),
    findGroup: (id: string) => groups.value.find((group) => group.id === id),
    userGroups: groups,
  }),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { convertFileSrc: (url: string) => url },
  registerPlugin: () => ({ scanDocuments: () => scan() }),
}));

let scope: ReturnType<typeof effectScope>;
beforeEach(() => {
  setActivePinia(createPinia());
  scope = effectScope();
  signedIn.value = true;
  groups.value = [group];
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('opens an editor in a permitted group and keeps unfinished work on a second tap', async () => {
  groups.value = [
    { id: 'class', effectivePermissions: ['create_notes'] },
    { ...group, id: 'other' },
  ];
  const { runAction } = scope.run(useNativeActions)!;
  const task = useTaskFormModal();
  const note = useNoteFormModal();
  await runAction('new-task');
  expect(task.payload).toMatchObject({
    groupId: 'other',
    prefill: { focusTitle: true },
  });
  await runAction('new-task');
  await runAction('new-note');
  expect(task.key).toBe(1);
  expect(note.isOpen).toBe(false);
  task.close();
  await runAction('new-note');
  expect(note.payload).toMatchObject({
    groupId: 'class',
    prefill: { focusTitle: true },
  });
});

it('goes to the group a widget is set to while it allows the action', async () => {
  groups.value = [
    group,
    { ...group, id: 'club' },
    { id: 'readonly', effectivePermissions: [] },
  ];
  const { runAction } = scope.run(useNativeActions)!;
  const task = useTaskFormModal();
  await runAction('new-task', 'club');
  expect(task.payload?.groupId).toBe('club');
  task.close();
  await runAction('new-task', 'readonly');
  expect(task.payload?.groupId).toBe('class');
});

it('takes a single PDF from Scan to the group’s file review', async () => {
  expect(isNativeAction('scan-documents')).toBe(true);
  scan.mockResolvedValueOnce({
    files: [
      { path: 'file:///Scan.pdf', name: 'Scan.pdf', type: 'application/pdf' },
    ],
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('pages')));
  const review = useGroupUploadModal();
  await scope.run(useNativeActions)!.runAction('scan-documents');
  await vi.waitFor(() => expect(review.isOpen).toBe(true));
  expect(review.payload?.groupId).toBe('class');
  expect(review.payload?.files.map((file) => file.name)).toEqual(['Scan.pdf']);
});

it('keeps the camera closed when signed out or missing permission', async () => {
  const { runAction } = scope.run(useNativeActions)!;
  signedIn.value = false;
  await runAction('scan-documents');
  signedIn.value = true;
  groups.value = [];
  await runAction('scan-documents');
  await runAction('new-task');
  expect(useTaskFormModal().isOpen).toBe(false);
  expect(scan).not.toHaveBeenCalled();
});

it('stays quiet on cancel and lets the user retry a failed scan', async () => {
  const { runAction } = scope.run(useNativeActions)!;
  scan
    .mockResolvedValueOnce({ files: [] })
    .mockRejectedValueOnce(new Error('unavailable'));
  await runAction('scan-documents');
  await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(1));
  expect(error).not.toHaveBeenCalled();
  await runAction('scan-documents');
  await vi.waitFor(() =>
    expect(error).toHaveBeenCalledWith('tasks.errors.scan_documents'),
  );
  expect(useGroupUploadModal().isOpen).toBe(false);
});
