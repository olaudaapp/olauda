import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import { useTaskPermissions } from './useTaskPermissions';

const group = vi.hoisted(() => ({
  effectivePermissions: [] as string[],
  muted: false,
}));
vi.mock('@/modules/groups/composables/useGroups', () => ({
  useGroups: () => ({ findGroup: () => group }),
}));
vi.mock('@/modules/account/stores/useUserStore', async () => {
  const { ref } = await import('vue');
  return { useUserStore: () => ({ user: ref({ id: 'me' }) }) };
});

const ME = 'me';
const task = (changes: Partial<Task> = {}) =>
  ({
    createdBy: ME,
    private: false,
    attachments: [],
    editors: [],
    editorNote: '',
    ...changes,
  }) as unknown as Task;
const file = (createdBy: string | null) =>
  [{ id: 'file', createdBy }] as Task['attachments'];
const edited = (id: string | null) => [{ id }] as Task['editors'];

describe('canChangePrivacy', () => {
  const may = (changes?: Partial<Task>) =>
    useTaskPermissions('group').canChangePrivacy(task(changes));

  beforeEach(() => {
    group.effectivePermissions = ['create_items', 'edit_other_content'];
    group.muted = false;
  });

  it('lets a member take back a task that is theirs alone', () => {
    expect(may()).toBe(true);
    expect(may({ attachments: file(ME), editors: edited(ME) })).toBe(true);
  });

  it.each<[string, Partial<Task>]>([
    ['another member’s task', { createdBy: 'ben' }],
    ['a task with someone else’s file', { attachments: file('ben') }],
    ['a task with a file of a deleted account', { attachments: file(null) }],
    ['a task someone else edited', { editors: edited('ben') }],
    ['a task with a remark', { editorNote: 'Only a)' }],
  ])('leaves %s with the group', (_, changes) => {
    expect(may(changes)).toBe(false);
  });

  it('shares a private task only where the member may add tasks', () => {
    expect(may({ private: true })).toBe(true);
    group.effectivePermissions = [];
    expect(may({ private: true })).toBe(false);
  });

  it('leaves everything as it is for a muted member', () => {
    group.muted = true;
    expect(may()).toBe(false);
    expect(may({ private: true })).toBe(false);
  });
});
