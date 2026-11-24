import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { CurrentUserDto } from '@/api/schema';
import { renewSession } from '@/modules/auth/utils/sessionQueries';

/**
 * Everything about the signed-in account. A change to how it signs in
 * refreshes all of it, the profile included, which shows the second factor
 * and whether a password is set.
 */
export const accountKeys = {
  all: ['account'] as const,
  me: () => [...accountKeys.all, 'me'] as const,
  mfa: () => [...accountKeys.all, 'mfa'] as const,
  passkeys: () => [...accountKeys.all, 'passkeys'] as const,
  sessions: () => [...accountKeys.all, 'sessions'] as const,
  agents: () => [...accountKeys.all, 'agents'] as const,
  signInMethods: () => [...accountKeys.all, 'sign-in-methods'] as const,
  providers: () => [...accountKeys.all, 'providers'] as const,
};

/**
 * `null` is final only once a refresh failed too, so a refetch after the
 * access token lapsed never takes a signed-in user for signed out.
 */
async function fetchCurrentUser(): Promise<CurrentUserDto | null> {
  const user = await unwrap(api.GET('/auth/me'));
  if (user || !(await renewSession())) return user;
  return unwrap(api.GET('/auth/me'));
}

/** The signed-in user, or `null` without a session. */
export const currentUserQuery = () =>
  queryOptions({ queryKey: accountKeys.me(), queryFn: fetchCurrentUser });

export const mfaStatusQuery = () =>
  queryOptions({
    queryKey: accountKeys.mfa(),
    queryFn: () => unwrap(api.GET('/mfa/status')),
  });

export const passkeysQuery = () =>
  queryOptions({
    queryKey: accountKeys.passkeys(),
    queryFn: () => unwrap(api.GET('/passkeys')),
  });

export const sessionsQuery = () =>
  queryOptions({
    queryKey: accountKeys.sessions(),
    queryFn: () => unwrap(api.GET('/auth/sessions')),
  });

/** The AI assistants connected to the account, most recently used first. */
export const connectedAgentsQuery = () =>
  queryOptions({
    queryKey: accountKeys.agents(),
    queryFn: () => unwrap(api.GET('/auth/agents')),
  });

export const signInMethodsQuery = () =>
  queryOptions({
    queryKey: accountKeys.signInMethods(),
    queryFn: () => unwrap(api.GET('/auth/sign-in-methods')),
  });

export const linkedProvidersQuery = () =>
  queryOptions({
    queryKey: accountKeys.providers(),
    queryFn: () => unwrap(api.GET('/auth/providers')),
  });
