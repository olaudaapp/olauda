import { API_BASE_URL } from '@/api/client';
import { isNativeApp } from '@/api/platform';
import { consumeLoginReturn, saveLoginReturn } from './loginReturn';
import { pageRestored } from './pageRestore';

// Set while the page leaves for the authorization server's logout. A request
// the ending session refuses starts a sign-in on its own, whose navigation
// would replace the logout's: the authorization server would still know the
// browser and sign it straight back in.
let signingOut = false;

/** Holds back every sign-in until the page has left for the logout. */
export function beginSignOut(): void {
  signingOut = true;
}

/** Lets sign-ins start again, for a sign-out that stays in the app. */
export function endSignOut(): void {
  signingOut = false;
}

export interface SignInOptions {
  /** Opens the sign-up instead of the sign-in, such as for an invite. */
  signUp?: boolean;
}

/**
 * Leaves the app to sign in at the auth client and comes back to the page the
 * visitor asked for. The web app goes through the API, which keeps the
 * session as the app's backend; the native apps open the system's browser for
 * signing in and keep their tokens themselves.
 */
export async function startSignIn({
  signUp = false,
}: SignInOptions = {}): Promise<void> {
  if (signingOut) return;
  const askedFor = consumeLoginReturn();
  const returnTo = askedFor ?? '/';

  if (isNativeApp) {
    const { signInNatively } = await import('@/api/nativeSession');
    await signInNatively({ signUp, returnTo });
    return;
  }

  const params = new URLSearchParams({ returnTo });
  if (signUp) params.set('signUp', 'true');
  window.location.assign(`${API_BASE_URL}/auth/login?${params}`);

  // The page left behind only shows a spinner. Loaded again, it leaves for
  // the sign-in once more, or opens the app for whoever has signed in since.
  void pageRestored().then(() => {
    if (askedFor) saveLoginReturn(askedFor);
    window.location.reload();
  });
}
