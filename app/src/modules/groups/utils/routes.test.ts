import { describe, expect, it } from 'vitest';
import { groupSwitchRoute } from './routes';

describe('groupSwitchRoute', () => {
  it('opens the fallback outside a group page', () => {
    expect(
      groupSwitchRoute(
        { name: 'private-todos', params: {}, meta: {} },
        'b',
        'group-tasks',
      ),
    ).toEqual({ name: 'group-tasks', params: { groupId: 'b' } });
  });

  it('opens the same page of the other group, keeping its params', () => {
    expect(
      groupSwitchRoute(
        {
          name: 'group-admin',
          params: { groupId: 'a', tab: 'members' },
          meta: {},
        },
        'b',
        'group-tasks',
      ),
    ).toEqual({
      name: 'group-admin',
      params: { groupId: 'b', tab: 'members' },
    });
  });

  it("opens the navigation entry's page from a page inside it", () => {
    expect(
      groupSwitchRoute(
        {
          name: 'group-task',
          params: { groupId: 'a', taskId: 't1' },
          meta: { navItem: 'group-tasks' },
        },
        'b',
        'group-dashboard',
      ),
    ).toEqual({ name: 'group-tasks', params: { groupId: 'b' } });

    expect(
      groupSwitchRoute(
        {
          name: 'group-schedule-lesson',
          params: { groupId: 'a', date: '2026-10-21', lessonId: 'l1' },
          meta: { navItem: 'group-schedule' },
        },
        'b',
        'group-dashboard',
      ),
    ).toEqual({ name: 'group-schedule', params: { groupId: 'b' } });
  });
});
