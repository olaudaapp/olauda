import { describe, expect, it } from 'vitest';
import { parsePushTarget, pushTargetRoute } from './pushTargets';

const GROUP = '7d1f4c1e-6c35-4f4f-9a43-2a4d6a1f0c11';
const OTHER_GROUP = '0b5a9c9e-1f8e-4c2b-a2f4-3f6e8d7c5b22';
const ANNOUNCEMENT = '4e2b8d6a-9c1f-4a3e-b5d7-1c8f2e6a9b33';

const page = (
  name: string,
  params: Record<string, string> = {},
  meta: Record<string, string> = {},
) => ({ name, params, meta });

describe('parsePushTarget', () => {
  it('reads the targets the API seals', () => {
    expect(
      parsePushTarget({
        view: 'announcement',
        group: GROUP,
        announcement: ANNOUNCEMENT,
      }),
    ).toEqual({
      view: 'announcement',
      group: GROUP,
      announcement: ANNOUNCEMENT,
    });
    expect(parsePushTarget({ view: 'schedule', group: GROUP })).toEqual({
      view: 'schedule',
      group: GROUP,
    });
  });

  it("reads the group a conversation's shortcut opens", () => {
    expect(parsePushTarget({ view: 'group', group: GROUP })).toEqual({
      view: 'group',
      group: GROUP,
    });
    expect(parsePushTarget({ view: 'group' })).toBeNull();
  });

  it('opens nothing for an unknown view or a missing id', () => {
    expect(parsePushTarget({ view: 'task', group: GROUP })).toBeNull();
    expect(parsePushTarget({ view: 'announcement', group: GROUP })).toBeNull();
    expect(parsePushTarget({ view: 'schedule' })).toBeNull();
  });
});

describe('pushTargetRoute', () => {
  it('opens the schedule of the changed group from anywhere', () => {
    expect(
      pushTargetRoute(
        { view: 'schedule', group: GROUP },
        page('group-task', { groupId: OTHER_GROUP, taskId: 'x' }),
      ),
    ).toEqual({ name: 'group-schedule', params: { groupId: GROUP } });
  });

  it('keeps the page for an announcement of the group on screen', () => {
    const target = {
      view: 'announcement',
      group: GROUP,
      announcement: ANNOUNCEMENT,
    } as const;
    expect(
      pushTargetRoute(
        target,
        page(
          'group-task',
          { groupId: GROUP, taskId: 'x' },
          { navItem: 'group-tasks' },
        ),
      ),
    ).toBeNull();
  });

  it('switches to the announcing group, or opens its home elsewhere', () => {
    const target = {
      view: 'announcement',
      group: GROUP,
      announcement: ANNOUNCEMENT,
    } as const;
    expect(
      pushTargetRoute(
        target,
        page(
          'group-note',
          { groupId: OTHER_GROUP, noteId: 'x' },
          { navItem: 'group-notes' },
        ),
      ),
    ).toEqual({ name: 'group-notes', params: { groupId: GROUP } });
    expect(pushTargetRoute(target, page('account-settings'))).toEqual({
      name: 'group-home',
      params: { groupId: GROUP },
    });
  });

  it('opens a group the way switching to it does', () => {
    const target = { view: 'group', group: GROUP } as const;
    expect(
      pushTargetRoute(
        target,
        page(
          'group-schedule',
          { groupId: GROUP },
          { navItem: 'group-schedule' },
        ),
      ),
    ).toBeNull();
    expect(
      pushTargetRoute(
        target,
        page(
          'group-note',
          { groupId: OTHER_GROUP, noteId: 'x' },
          { navItem: 'group-notes' },
        ),
      ),
    ).toEqual({ name: 'group-notes', params: { groupId: GROUP } });
  });
});
