import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';

export const signInKeys = {
  all: ['signIn'] as const,
  access: () => [...signInKeys.all, 'access'] as const,
};

/** Whether sign-ups are open and whether the platform is shut down. */
export const signInAccessQuery = () =>
  queryOptions({
    queryKey: signInKeys.access(),
    queryFn: ({ signal }) => unwrap(api.GET('/auth/access', { signal })),
  });
