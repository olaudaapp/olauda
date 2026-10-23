import { useRouter } from 'vue-router';
import { useSession } from './useSession';
import { clearLoginReturn } from '@/modules/auth/utils/loginReturn';

/**
 * Ends the session. The web app leaves for the authorization server's
 * logout and comes back to its start; otherwise, as in the native apps, the
 * login page opens. Local state is cleared even if the server can't be told.
 */
export function useLogout(): () => Promise<void> {
  const router = useRouter();
  const { logout: endSession } = useSession();

  return async () => {
    clearLoginReturn();
    if (!(await endSession())) await router.push({ name: 'login' });
  };
}
