import createClient from 'openapi-fetch';
import { ApiError } from './errors';
import type { paths } from './schema';

/**
 * The typed client of the authorization server, which serves these pages
 * from its own origin. Requests resolve to `{ data }` or `{ error }`;
 * `unwrap` turns them into the data or a thrown `ApiError`.
 */
const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_AUTH_URL || '',
  credentials: 'same-origin',
});

export default api;

type ApiResult = { data?: unknown; error?: unknown; response: Response };

/** What a request answers with when it succeeds. */
type SuccessData<R extends ApiResult> = R extends { error?: never }
  ? R['data']
  : never;

/** The data of a successful request; any other answer throws an `ApiError`. */
export async function unwrap<R extends ApiResult>(
  pending: Promise<R>,
): Promise<SuccessData<R>> {
  const result = await pending;
  if (result.response.ok) return result.data as SuccessData<R>;
  throw new ApiError(result.response.status, result.error);
}
