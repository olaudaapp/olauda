import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useGroupFileUpload } from './useGroupFileUpload';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/common/composables/useToast', () => ({
  useToast: () => ({ error: vi.fn() }),
}));
vi.mock('./useGroups', () => ({
  useGroups: () => ({
    findGroup: (id: string) => ({
      effectivePermissions:
        id === 'notes' ? ['create_notes'] : ['create_items', 'create_notes'],
    }),
    userGroups: { value: [{}] },
  }),
}));

const files = [
  new File(['worksheet'], 'worksheet.pdf', { type: 'application/pdf' }),
];

beforeEach(() => {
  setActivePinia(createPinia());
});

it('keeps shared files local until a destination is chosen', async () => {
  await useGroupFileUpload()('both', () => Promise.resolve(files));
  expect(useGroupUploadModal().payload).toEqual({ groupId: 'both', files });
  expect(useNoteFormModal().isOpen).toBe(false);
});

it('opens the only permitted destination directly', async () => {
  await useGroupFileUpload()('notes', () => Promise.resolve(files));
  expect(useNoteFormModal().payload?.prefill.sharedFiles).toEqual(files);
  expect(useGroupUploadModal().isOpen).toBe(false);
});
