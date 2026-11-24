import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';

export const consentKeys = {
  all: ['consent'] as const,
  request: (requestId: string) => [...consentKeys.all, requestId] as const,
};

/**
 * What an AI assistant asks for before the user connects it. Neither an
 * expired request nor a missing sign-in gets better by asking again.
 */
export const consentRequestQuery = (requestId: string) =>
  queryOptions({
    queryKey: consentKeys.request(requestId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/auth/consent/{request_id}', {
          params: { path: { request_id: requestId } },
          signal,
        }),
      ),
    retry: false,
    staleTime: Infinity,
  });
