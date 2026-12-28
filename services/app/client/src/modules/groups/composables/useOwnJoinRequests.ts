import { useLocalStorage } from '@vueuse/core';
import {
  confirmedJoinRequest,
  currentJoinRequests,
  withJoinRequest,
  type OwnJoinRequest,
} from '@/modules/groups/utils/joinRequests';

/*
 * localStorage (not sessionStorage) is used on purpose: whoever asked comes
 * back from the chat in another tab, and signing up can leave the app.
 */
const requests = useLocalStorage<OwnJoinRequest[]>('olauda:join-requests', []);

// Nothing about them is kept for longer than they are of use.
if (requests.value.length > 0) {
  requests.value = currentJoinRequests(requests.value, Date.now());
}

/** The requests to join a group that were made on this device. */
export function useOwnJoinRequests() {
  const findOwnRequest = (groupId: string) =>
    requests.value.find((request) => request.groupId === groupId);

  const findOwnRequestByToken = (token: string) =>
    requests.value.find((request) => request.token === token);

  function saveOwnRequest(request: OwnJoinRequest): void {
    requests.value = withJoinRequest(requests.value, request);
  }

  function forgetOwnRequest(token: string): void {
    requests.value = requests.value.filter(
      (request) => request.token !== token,
    );
  }

  /** The request to join with after signing in, which happens only once. */
  function takeConfirmedRequest(): OwnJoinRequest | undefined {
    const request = confirmedJoinRequest(requests.value, Date.now());
    if (request) saveOwnRequest({ ...request, confirmedAt: undefined });
    return request;
  }

  return {
    findOwnRequest,
    findOwnRequestByToken,
    saveOwnRequest,
    forgetOwnRequest,
    takeConfirmedRequest,
  };
}
