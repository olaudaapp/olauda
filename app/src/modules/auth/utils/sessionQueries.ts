import { queryOptions } from '@tanstack/vue-query';
import api, { refreshSession, unwrap } from '@/api/client';
import { isSessionRejected } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import type { AccessStatusDto, GroupStatusDto } from '@/api/schema';

export const sessionKey = ['session'] as const;
export const accessStatusKey = ['accessStatus'] as const;

/**
 * Whether the refresh cookie still holds a session the server renewed. The
 * endpoints that answer signed-out visitors only see the access token, which
 * lapses long before the session does, so they ask this before taking an
 * empty answer as final.
 */
export async function renewSession(): Promise<boolean> {
  try {
    await refreshSession();
    return true;
  } catch (error) {
    if (isSessionRejected(error)) return false;
    throw error;
  }
}

/**
 * "Not authenticated" is final only once a refresh failed too. Every load of
 * the status goes through here, so a refetch can never take a signed-in user
 * for signed out.
 */
async function fetchSessionStatus(): Promise<GroupStatusDto> {
  const status = await unwrap(api.GET('/groups/status'));
  if (status.authenticated || !(await renewSession())) return status;
  return unwrap(api.GET('/groups/status'));
}

/** Whether the user is signed in, with their groups. */
export const sessionStatusQuery = () =>
  queryOptions({ queryKey: sessionKey, queryFn: fetchSessionStatus });

/**
 * Whether superadmins paused sign-ups or shut the platform down, for the
 * pages to say so upfront. The server enforces both regardless.
 */
export const accessStatusQuery = () =>
  queryOptions({
    queryKey: accessStatusKey,
    queryFn: ({ signal }) => unwrap(api.GET('/system/access', { signal })),
  });

const SHUT_DOWN: AccessStatusDto = { shutdown: true, registrationOpen: false };

/** A request just met shutdown, which closes sign-ups as well. */
export function markShutDown(): void {
  queryClient.setQueryData(accessStatusKey, SHUT_DOWN);
}
