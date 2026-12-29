/** The ways to sign in, as the authorization server names them in the cookie. */
const SIGN_IN_METHODS = ['password', 'passkey', 'google', 'apple'] as const;

export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

const COOKIE_PREFIX = '__Host-last_sign_in=';

/**
 * How this browser last signed in, from `document.cookie`, or `null`. The
 * server sets the cookie with every sign-in (`last_sign_in_cookie`).
 */
export function parseLastSignIn(cookies: string): SignInMethod | null {
  const value = cookies
    .split('; ')
    .find((cookie) => cookie.startsWith(COOKIE_PREFIX))
    ?.slice(COOKIE_PREFIX.length);
  return SIGN_IN_METHODS.find((method) => method === value) ?? null;
}
