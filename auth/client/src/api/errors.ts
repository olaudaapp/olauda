import i18n from '@/i18n';
import type { ErrorBody, ErrorCode } from './schema';

const FORBIDDEN = 403;
const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;
const SECONDS_PER_MINUTE = 60;

/**
 * A request the authorization server answered with an error. The body's `error` text is
 * English and meant for debugging; reasons worth telling apart come as a
 * `code`.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly body: ErrorBody | undefined;

  /** `body` is whatever the response carried, checked before it is kept. */
  constructor(status: number, body: unknown) {
    const errorBody = isErrorBody(body) ? body : undefined;
    super(
      errorBody?.error ??
        `The authorization server answered with status ${status}.`,
    );
    this.name = 'ApiError';
    this.status = status;
    this.body = errorBody;
  }

  get code(): ErrorCode | undefined {
    return this.body?.code ?? undefined;
  }

  /** Reads the error from a response, which is consumed. */
  static async from(response: Response): Promise<ApiError> {
    // Proxies and timeouts answer without the server's JSON.
    const body: unknown = await response.json().catch(() => undefined);
    return new ApiError(response.status, body);
  }
}

function isErrorBody(body: unknown): body is ErrorBody {
  return (
    typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
  );
}

export function apiErrorCode(err: unknown): ErrorCode | undefined {
  return err instanceof ApiError ? err.code : undefined;
}

export function apiErrorStatus(err: unknown): number | undefined {
  return err instanceof ApiError ? err.status : undefined;
}

/** Whole minutes until a locked action may be tried again, at least one. */
export function retryAfterMinutes(err: unknown): number {
  const seconds = err instanceof ApiError ? err.body?.retryAfter : undefined;
  return typeof seconds === 'number'
    ? Math.max(1, Math.ceil(seconds / SECONDS_PER_MINUTE))
    : 1;
}

/** Whether the server refused the request for being one too many. */
function isRateLimited(err: unknown): boolean {
  return apiErrorStatus(err) === TOO_MANY_REQUESTS;
}

/**
 * Whether a request failed only because the user cancelled confirming who
 * they are. That was their choice, so it is no error worth showing.
 */
export function isReauthDeclined(err: unknown): boolean {
  return (
    apiErrorStatus(err) === FORBIDDEN && apiErrorCode(err) === 'REAUTH_REQUIRED'
  );
}

/** Whether the request was aborted, by a newer one or by leaving the page. */
function isAborted(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/**
 * Whether the request failed for a reason that passes on its own: no answer at
 * all (offline, or the server restarting during a deploy), an unexpected server
 * error or a rate limit. Such a failure says nothing about the session. A
 * server error the server names with a code is none of these: it lasts
 * until someone acts, so retrying is futile.
 */
export function isTransientFailure(err: unknown): boolean {
  if (isAborted(err)) return false;
  if (!(err instanceof ApiError)) return err instanceof TypeError;
  if (err.status === TOO_MANY_REQUESTS) return true;
  return err.status >= FIRST_SERVER_ERROR && err.code === undefined;
}

/**
 * The message for a failed request in the user's language: the shared one
 * for a rate limit, which any action can meet, else the fallback naming what
 * failed. The server's own `error` text is English and meant for developers,
 * so it is never shown; a reason worth telling apart comes as a `code` its
 * caller maps.
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (isRateLimited(err)) return i18n.global.t('common.errors.rate_limited');
  return fallback;
}
