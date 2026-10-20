import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { accessStatusQuery } from '@/modules/auth/utils/sessionQueries';

/**
 * Whether sign-ups are open and the platform is up, kept current by live
 * updates. Until it loads, the forms stay usable: the server refuses what
 * they may not do with a reason of its own.
 */
export function useAccessStatus() {
  const { data } = useQuery(accessStatusQuery());

  return {
    registrationOpen: computed(() => data.value?.registrationOpen ?? true),
    shutdown: computed(() => data.value?.shutdown ?? false),
  };
}
