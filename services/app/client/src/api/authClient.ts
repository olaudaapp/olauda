import createClient from 'openapi-fetch';
import type { paths } from './authSchema';

/**
 * The typed client of the authorization server: for the auth client, which is
 * served from the server's own origin, and for the native apps, which sign
 * in and refresh there themselves. Requests resolve to `{ data }` or
 * `{ error }`; `unwrap` from `@/api/client` turns them into the data or a
 * thrown `ApiError`.
 */
const authApi = createClient<paths>({
  baseUrl: import.meta.env.VITE_AUTH_URL || '',
  credentials: 'same-origin',
});

export default authApi;

/** OAuth's endpoints take forms (RFC 6749 section 3.2), not JSON. */
export const asForm = {
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  bodySerializer: (body: Record<string, string | null | undefined>) =>
    new URLSearchParams(
      Object.entries(body).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    ),
};
