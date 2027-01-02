import { describe, expect, it } from 'vitest';
import { groupSwitchRoute, membersOnlyRoute } from './routes';

describe('membersOnlyRoute', () => {
  it('keeps the address, whose parts the router encodes again', () => {
    expect(
      membersOnlyRoute({
        path: '/groups/a/notes/shelves/K%C3%BCnste%20%2F%20Musik',
        query: { course: 'all' },
        hash: '#top',
      }),
    ).toEqual({
      name: 'group-members-only',
      params: { path: ['groups', 'a', 'notes', 'shelves', 'Künste / Musik'] },
      query: { course: 'all' },
      hash: '#top',
    });
  });
});

describe('groupSwitchRoute', () => {
  it('opens the fallback outside a group page', () => {
    expect(
      groupSwitchRoute(
        { name: 'groups', params: {}, meta: {} },
        'b',
        'group-tasks',
      ),
    ).toEqual({ name: 'group-tasks', params: { groupId: 'b' } });
  });

  it('opens the fallback from the course setup, which each group asks for itself', () => {
    expect(
      groupSwitchRoute(
        { name: 'group-course-setup', params: { groupId: 'a' }, meta: {} },
        'b',
        'group-home',
      ),
    ).toEqual({ name: 'group-home', params: { groupId: 'b' } });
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
        'group-home',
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
        'group-home',
      ),
    ).toEqual({ name: 'group-schedule', params: { groupId: 'b' } });
  });
});
