import { describe, expect, it } from 'vitest';
import { followedShare, sharePageRoute, shareRoute } from './routes';

const TOKEN = 'a'.repeat(12);
const NOTE = { kind: 'note', id: 'note-1' } as const;

const navigation = (
  name: string,
  params: Record<string, string>,
  share?: string,
): Parameters<typeof followedShare>[0] => ({
  name,
  params,
  query: share === undefined ? {} : { share },
});

describe('share links', () => {
  it('open the address of the task or note itself', () => {
    expect(shareRoute('group-1', NOTE, TOKEN)).toEqual({
      name: 'group-note',
      params: { groupId: 'group-1', noteId: 'note-1' },
      query: { share: TOKEN },
    });
  });

  it('are recognized when followed, and shown at the same address', () => {
    const share = followedShare(
      navigation('group-task', { groupId: 'g', taskId: 't' }, TOKEN),
    );

    expect(share).toEqual({
      groupId: 'g',
      target: { kind: 'task', id: 't' },
      token: TOKEN,
    });
    expect(sharePageRoute(share!)).toEqual({
      name: 'share',
      params: { sharedGroupId: 'g', section: 'tasks', contentId: 't' },
      query: { share: TOKEN },
    });
  });

  it('are nothing else', () => {
    const task = { groupId: 'g', taskId: 't' };

    expect(followedShare(navigation('group-task', task))).toBeNull();
    expect(followedShare(navigation('group-task', task, 'abc'))).toBeNull();
    expect(
      followedShare(navigation('group-tasks', { groupId: 'g' }, TOKEN)),
    ).toBeNull();
  });
});
