import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, nullIfNotFound } from '@/api/errors';
import type { GroupTopic, InvitePreviewDto } from '@/api/schema';

/**
 * Everything loaded for one group sits below its key, sorted by the live
 * update topic that announces its changes: an event for a group's topic
 * invalidates exactly `groupKeys.topic(groupId, topic)`, and leaving the group
 * can drop all of it.
 */
export const groupKeys = {
  all: ['groups'] as const,
  group: (groupId: string) => [...groupKeys.all, groupId] as const,
  topic: (groupId: string, topic: GroupTopic) =>
    [...groupKeys.group(groupId), topic] as const,
  summary: (groupId: string) =>
    [...groupKeys.topic(groupId, 'settings'), 'summary'] as const,
  permissions: (groupId: string) =>
    [...groupKeys.topic(groupId, 'settings'), 'permissions'] as const,
  members: (groupId: string) =>
    [...groupKeys.topic(groupId, 'members'), 'list'] as const,
  bans: (groupId: string) =>
    [...groupKeys.topic(groupId, 'members'), 'bans'] as const,
  invites: (groupId: string) =>
    [...groupKeys.topic(groupId, 'members'), 'invites'] as const,
  /** Members see the subjects at `courseKeys.subjects`. */
  adminSubjects: (groupId: string) =>
    [...groupKeys.topic(groupId, 'subjects'), 'admin'] as const,
  /** Every change of the schedule, past weeks included. */
  adminSubstitutions: (groupId: string) =>
    [
      ...groupKeys.topic(groupId, 'schedule'),
      'substitutions',
      'admin',
    ] as const,
};

/**
 * Invite links, by token: whoever opens one may not belong to its group, so
 * its preview lives outside the group's keys and its own stream keeps it
 * current.
 */
export const inviteKeys = {
  all: ['invites'] as const,
  preview: (token: string) => [...inviteKeys.all, 'preview', token] as const,
};

async function loadInvitePreview(
  token: string,
  signal: AbortSignal,
): Promise<InvitePreviewDto | null> {
  try {
    return await unwrap(
      api.GET('/invites/{token}', { params: { path: { token } }, signal }),
    );
  } catch (error) {
    if (apiErrorCode(error) === 'INVALID_INVITE') return null;
    throw error;
  }
}

/** What an invite link leads to, or `null` once it no longer opens. */
export const invitePreviewQuery = (token: string) =>
  queryOptions({
    queryKey: inviteKeys.preview(token),
    queryFn: ({ signal }) => loadInvitePreview(token, signal),
  });

/** Requests to join, by the token of their link, like invites. */
export const joinRequestKeys = {
  detail: (token: string) => ['join-requests', token] as const,
};

/** What became of a request to join, or `null` once its link no longer works. */
export const joinRequestQuery = (token: string) =>
  queryOptions({
    queryKey: joinRequestKeys.detail(token),
    queryFn: ({ signal }) =>
      nullIfNotFound(
        unwrap(
          api.GET('/join-requests/{token}', {
            params: { path: { token } },
            signal,
          }),
        ),
      ),
  });

/**
 * The same for a member showing the link to others: it lives with the group's
 * members, so it reloads as soon as someone joins.
 */
export const shownInviteQuery = (groupId: string, token: string) =>
  queryOptions({
    queryKey: [
      ...groupKeys.topic(groupId, 'members'),
      'shown-invite',
      token,
    ] as const,
    queryFn: ({ signal }) => loadInvitePreview(token, signal),
  });

/** A group the caller may open, such as one a superadmin is not a member of. */
export const groupSummaryQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.summary(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const groupMembersQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.members(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/members', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const groupBansQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.bans(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/banned-users', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const groupInvitesQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.invites(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/invites', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const groupPermissionsQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.permissions(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/permissions', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

/** The subjects with their courses, for members who may edit them. */
export const groupAdminSubjectsQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.adminSubjects(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/subjects', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const groupAdminSubstitutionsQuery = (groupId: string) =>
  queryOptions({
    queryKey: groupKeys.adminSubstitutions(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/schedule/subs', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });
