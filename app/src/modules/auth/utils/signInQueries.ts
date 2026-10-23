import { queryOptions } from '@tanstack/vue-query';
import authApi from '@/api/authClient';
import { unwrap } from '@/api/client';

export const signInKeys = {
  all: ['signIn'] as const,
  access: () => [...signInKeys.all, 'access'] as const,
};

/** Whether sign-ups are open and whether the platform is shut down. */
export const signInAccessQuery = () =>
  queryOptions({
    queryKey: signInKeys.access(),
    queryFn: ({ signal }) => unwrap(authApi.GET('/auth/access', { signal })),
  });
