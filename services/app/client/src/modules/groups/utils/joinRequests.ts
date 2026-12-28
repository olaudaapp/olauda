import type { RouteLocationNamedRaw } from 'vue-router';

/** Someone's request to join a group, made on this device. */
export interface OwnJoinRequest {
  groupId: string;
  /** What the link of the request carries. */
  token: string;
  /** Never leaves this device but to join: it proves who made the request. */
  secret: string;
  /** Whether the link went out; one that didn't is used for the next try. */
  isSent: boolean;
  createdAt: number;
  /** When they chose to join but had to sign in first. */
  confirmedAt?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** A request lasts a week, and as long again once a member allowed it. */
const MAX_AGE_MS = 14 * DAY_MS;
/** Signing up can take a while, such as until an email arrives. */
const CONFIRMED_FOR_MS = DAY_MS;

export function joinRequestRoute(token: string): RouteLocationNamedRaw {
  return { name: 'group-join-request', params: { token } };
}

/** The requests that may still lead into a group. */
export function currentJoinRequests(
  requests: readonly OwnJoinRequest[],
  now: number,
): OwnJoinRequest[] {
  return requests.filter(({ createdAt }) => now - createdAt < MAX_AGE_MS);
}

/** `requests` with `request` as the only one for its group. */
export function withJoinRequest(
  requests: readonly OwnJoinRequest[],
  request: OwnJoinRequest,
): OwnJoinRequest[] {
  return [
    ...requests.filter(({ groupId }) => groupId !== request.groupId),
    request,
  ];
}

/** The request to join with right after signing in. */
export function confirmedJoinRequest(
  requests: readonly OwnJoinRequest[],
  now: number,
): OwnJoinRequest | undefined {
  return requests.find(
    ({ confirmedAt }) =>
      confirmedAt !== undefined && now - confirmedAt < CONFIRMED_FOR_MS,
  );
}
