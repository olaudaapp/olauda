import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { signInAccessQuery } from '@/modules/auth/utils/signInQueries';

/**
 * Whether sign-ups are open, as the auth client tells upfront. Until it loads,
 * the forms stay usable: the server refuses what they may not do with a
 * reason of its own.
 */
export function useSignInAccess() {
  const { data } = useQuery(signInAccessQuery());

  return {
    registrationOpen: computed(() => data.value?.registrationOpen ?? true),
    shutdown: computed(() => data.value?.shutdown ?? false),
  };
}
