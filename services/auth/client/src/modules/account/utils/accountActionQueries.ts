import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';

export const accountActionKeys = {
  all: ['accountAction'] as const,
  state: () => [...accountActionKeys.all, 'state'] as const,
};

/**
 * The account action this browser opened: what it is for, whose account,
 * and whether the user still has to confirm who they are. An expired one is
 * not retried; it has to be started again in the app.
 */
export const accountActionQuery = () =>
  queryOptions({
    queryKey: accountActionKeys.state(),
    queryFn: ({ signal }) =>
      unwrap(api.GET('/auth/account-action/state', { signal })),
    retry: false,
    staleTime: 0,
  });
