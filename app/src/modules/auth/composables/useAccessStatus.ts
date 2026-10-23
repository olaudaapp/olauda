import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { accessStatusQuery } from '@/modules/auth/utils/sessionQueries';

/**
 * Whether the platform is shut down, kept current by live updates. Until it
 * loads, the app counts as up: the server refuses what it can't do with a
 * reason of its own.
 */
export function useAccessStatus() {
  const { data } = useQuery(accessStatusQuery());

  return {
    shutdown: computed(() => data.value?.shutdown ?? false),
  };
}
