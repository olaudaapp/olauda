import { API_BASE_URL } from '@/api/client';
import { isNativeApp } from '@/api/platform';
import { consumeLoginReturn } from './loginReturn';

/** Where the login UI lives, for links to its pages. */
const LOGIN_UI_URL: string = import.meta.env.VITE_AUTH_URL || '';

export interface SignInOptions {
  /** Opens the sign-up instead of the sign-in, such as for an invite. */
  signUp?: boolean;
}

/**
 * Leaves the app to sign in at the login UI and comes back to the page the
 * visitor asked for. The web app goes through the API, which keeps the
 * session as the app's backend; the native apps open the system browser and
 * keep their tokens themselves.
 */
export async function startSignIn({
  signUp = false,
}: SignInOptions = {}): Promise<void> {
  const returnTo = consumeLoginReturn() ?? '/';

  if (isNativeApp) {
    const { signInNatively } = await import('@/api/nativeSession');
    await signInNatively({ signUp, returnTo });
    return;
  }

  const params = new URLSearchParams({ returnTo });
  if (signUp) params.set('signUp', 'true');
  window.location.assign(`${API_BASE_URL}/auth/login?${params}`);
}

/** A page of the login UI, such as the password reset. */
export function loginUiUrl(
  path: string,
  query: Record<string, string> = {},
): string {
  const search = new URLSearchParams(query).toString();
  return `${LOGIN_UI_URL}${path}${search ? `?${search}` : ''}`;
}
