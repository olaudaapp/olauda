import { computed, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { accessStatusQuery } from '@/modules/auth/utils/sessionQueries';
import { useEnterApp } from './useEnterApp';
import { useSession } from './useSession';

/**
 * Lets whoever shutdown turned away back in as soon as it ends. Their
 * session outlived it on the server, so they continue where they were
 * headed without signing in again. Signed-in users learn of a shutdown from
 * their own stream ending, so only signed-out tabs watch the status.
 */
export function useResumeAfterShutdown(): void {
  const { isLoggedIn } = useSession();
  const enterApp = useEnterApp();
  const { data: status } = useQuery({
    ...accessStatusQuery(),
    enabled: computed(() => !isLoggedIn.value),
  });

  watch(
    () => status.value?.shutdown,
    (isDown, wasDown) => {
      if (wasDown && !isDown && !isLoggedIn.value) void enterApp();
    },
  );
}
