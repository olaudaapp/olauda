import { describe, expect, it } from 'vitest';
import { QueryClient, type QueryKey } from '@tanstack/vue-query';
import type { Event as LiveEvent } from '@/api/schema';
import { invalidationsFor } from './liveUpdates';

const GROUP = '7d1f4c1e-6c35-4f4f-9a43-2a4d6a1f0c11';
const OTHER_GROUP = '0b5a9c9e-1f8e-4c2b-a2f4-3f6e8d7c5b22';
const USER = '4e2b8d6a-9c1f-4a3e-b5d7-1c8f2e6a9b33';
const OTHER_USER = 'a9c3e5f7-2b4d-4f6a-8c1e-5d7b9f1a3c44';

const CACHED: QueryKey[] = [
  ['session'],
  ['accessStatus'],
  ['invites', 'preview', 'token'],
  ['account', 'me'],
  ['account', 'passkeys'],
  ['taskMarks', 'checks'],
  ['systemAnnouncements'],
  ['admin', 'system-announcements'],
  ['admin', 'access-controls'],
  ['admin', 'attention'],
  ['admin', 'reports'],
  ['admin', 'stats', 'summary'],
  ['admin', 'users', 'list', { page: 1 }],
  ['admin', 'users', 'detail', USER, 'sessions'],
  ['admin', 'users', 'detail', OTHER_USER, 'sessions'],
  ['admin', 'groups', 'list', { page: 1 }],
  ['admin', 'security', 'anomalies', '24h'],
  ['admin', 'security', 'network-blocks'],
  ['groups', GROUP, 'tasks', 'list', { archived: false }],
  ['groups', GROUP, 'schedule', 'lessons'],
  ['groups', GROUP, 'notes', 'list', { personalized: true }],
  ['groups', GROUP, 'members', 'list'],
  ['groups', GROUP, 'announcements', 'list'],
  ['groups', OTHER_GROUP, 'tasks', 'list', { archived: false }],
  ['groups', OTHER_GROUP, 'schedule', 'lessons'],
  ['groups', GROUP, 'suggestions', 'current'],
  ['groups', OTHER_GROUP, 'suggestions', 'current'],
  ['groups', GROUP, 'calendarFeed'],
  ['groups', GROUP, 'taskCompletions'],
  ['groups', OTHER_GROUP, 'taskCompletions'],
  ['groups', GROUP, 'shares'],
  ['groups', OTHER_GROUP, 'shares'],
];

/** The cached keys a live update marks stale. */
function invalidatedBy(event: LiveEvent, signedIn = true): QueryKey[] {
  const client = new QueryClient();
  for (const key of CACHED) client.setQueryData(key, 'loaded');
  const cache = client.getQueryCache();
  const hit = new Set(
    invalidationsFor(event, signedIn).flatMap((filters) =>
      cache.findAll(filters).map(({ queryHash }) => queryHash),
    ),
  );
  return cache
    .getAll()
    .filter(({ queryHash }) => hit.has(queryHash))
    .map(({ queryKey }) => queryKey);
}

describe('invalidationsFor', () => {
  it('reloads only the topic of the group that changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'notes' }),
    ).toEqual([['groups', GROUP, 'notes', 'list', { personalized: true }]]);
  });

  it('reloads the suggestions, which added homework answers, when a task changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'tasks' }),
    ).toEqual([
      ['groups', GROUP, 'tasks', 'list', { archived: false }],
      ['groups', GROUP, 'suggestions', 'current'],
    ]);
  });

  it('reloads only the numbers, not the tasks, when someone completed one', () => {
    expect(
      invalidatedBy({
        scope: 'group',
        groupId: GROUP,
        topic: 'taskCompletions',
      }),
    ).toEqual([['groups', GROUP, 'taskCompletions']]);
  });

  it('reloads only the suggestions of the group when one was answered', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'suggestions' }),
    ).toEqual([['groups', GROUP, 'suggestions', 'current']]);
  });

  it('reloads only the member’s calendar link when it changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'calendarFeed' }),
    ).toEqual([['groups', GROUP, 'calendarFeed']]);
  });

  it('reloads the session when a membership or setting of a group changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'members' }),
    ).toEqual([
      ['session'],
      ['groups', GROUP, 'members', 'list'],
      ['groups', GROUP, 'suggestions', 'current'],
      ['groups', GROUP, 'taskCompletions'],
      ['groups', GROUP, 'shares'],
    ]);
  });

  it('reloads only what the member may stop sharing when it changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'shares' }),
    ).toEqual([['groups', GROUP, 'shares']]);
  });

  it('reloads what the permissions decide when they changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'settings' }),
    ).toEqual([
      ['session'],
      ['groups', GROUP, 'members', 'list'],
      ['groups', GROUP, 'shares'],
    ]);
  });

  it('reloads the views a course choice filters, and the profile', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'courses' }),
    ).toEqual([
      ['session'],
      ['account', 'me'],
      ['groups', GROUP, 'tasks', 'list', { archived: false }],
      ['groups', GROUP, 'schedule', 'lessons'],
      ['groups', GROUP, 'notes', 'list', { personalized: true }],
      ['groups', GROUP, 'suggestions', 'current'],
    ]);
  });

  it('reloads the session when the courses on offer changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'subjects' }),
    ).toEqual([
      ['session'],
      ['groups', GROUP, 'tasks', 'list', { archived: false }],
      ['groups', GROUP, 'schedule', 'lessons'],
      ['groups', GROUP, 'notes', 'list', { personalized: true }],
      ['groups', GROUP, 'suggestions', 'current'],
    ]);
  });

  it('reloads the notes and suggestions, which name lessons, when the schedule changed', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'schedule' }),
    ).toEqual([
      ['groups', GROUP, 'schedule', 'lessons'],
      ['groups', GROUP, 'notes', 'list', { personalized: true }],
      ['groups', GROUP, 'suggestions', 'current'],
    ]);
  });

  it('reloads the marked tasks of the group and the marks themselves', () => {
    expect(
      invalidatedBy({ scope: 'group', groupId: GROUP, topic: 'taskMarks' }),
    ).toEqual([
      ['taskMarks', 'checks'],
      ['groups', GROUP, 'tasks', 'list', { archived: false }],
    ]);
  });

  it('reloads the profile when account settings changed', () => {
    expect(invalidatedBy({ scope: 'account', topic: 'profile' })).toEqual([
      ['account', 'me'],
    ]);
  });

  it('reloads the whole account after a security change', () => {
    expect(invalidatedBy({ scope: 'account', topic: 'security' })).toEqual([
      ['account', 'me'],
      ['account', 'passkeys'],
    ]);
  });

  it('reloads the reports and their count for superadmins', () => {
    expect(invalidatedBy({ scope: 'admin', topic: 'reports' })).toEqual([
      ['admin', 'attention'],
      ['admin', 'reports'],
      ['admin', 'stats', 'summary'],
    ]);
  });

  it('reloads the accounts and what names them for superadmins', () => {
    expect(invalidatedBy({ scope: 'admin', topic: 'users' })).toEqual([
      ['admin', 'attention'],
      ['admin', 'reports'],
      ['admin', 'stats', 'summary'],
      ['admin', 'users', 'list', { page: 1 }],
      ['admin', 'users', 'detail', USER, 'sessions'],
      ['admin', 'users', 'detail', OTHER_USER, 'sessions'],
    ]);
  });

  it('reloads the blocks and the anomalies they mark for superadmins', () => {
    expect(invalidatedBy({ scope: 'admin', topic: 'networkBlocks' })).toEqual([
      ['admin', 'attention'],
      ['admin', 'security', 'anomalies', '24h'],
      ['admin', 'security', 'network-blocks'],
    ]);
  });

  it('reloads only that account’s devices for superadmins', () => {
    expect(
      invalidatedBy({ scope: 'adminUser', userId: USER, topic: 'sessions' }),
    ).toEqual([['admin', 'users', 'detail', USER, 'sessions']]);
  });

  it('reloads the groups and what names them for superadmins', () => {
    expect(invalidatedBy({ scope: 'admin', topic: 'groups' })).toEqual([
      ['admin', 'attention'],
      ['admin', 'reports'],
      ['admin', 'stats', 'summary'],
      ['admin', 'groups', 'list', { page: 1 }],
    ]);
  });

  it('reloads the system announcements of superadmins when they change', () => {
    expect(
      invalidatedBy({ scope: 'platform', topic: 'systemAnnouncements' }),
    ).toEqual([['systemAnnouncements'], ['admin', 'system-announcements']]);
  });

  it('reloads the access status and its controls when they change', () => {
    expect(invalidatedBy({ scope: 'platform', topic: 'access' })).toEqual([
      ['accessStatus'],
      ['admin', 'access-controls'],
      ['admin', 'attention'],
    ]);
  });

  it('leaves a link’s own stream to the page that follows it', () => {
    expect(invalidatedBy({ scope: 'invite' })).toEqual([]);
  });

  it('reloads everything after a resync', () => {
    expect(invalidatedBy({ scope: 'resync' })).toHaveLength(CACHED.length);
  });

  it('reloads only the access status after a resync of the public stream', () => {
    expect(invalidatedBy({ scope: 'resync' }, false)).toEqual([
      ['accessStatus'],
    ]);
  });
});
