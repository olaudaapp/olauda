import type { ReauthRequest } from '@/api/reauth';

const STORAGE_KEY = 'olauda:pending-reauth';
/** Matches the authorization server's recent sign-in window. */
const MAX_AGE_MS = 10 * 60 * 1000;

const PASSKEY_PATH = /^\/passkeys\/([^/]+)$/;

/**
 * The sensitive actions that can be interrupted by a web confirmation round
 * trip and completed automatically once the user returns.
 */
export type PendingReauthAction =
  | { kind: 'delete-account' }
  | { kind: 'remove-password' }
  | { kind: 'data-export' }
  | { kind: 'deactivate-mfa' }
  | { kind: 'unlink-google' }
  | { kind: 'unlink-apple' }
  | { kind: 'remove-passkey'; id: string };

interface StoredPendingReauth {
  action: PendingReauthAction;
  expiresAt: number;
}

/** Maps a `REAUTH_REQUIRED` API request to its resumable action, if known. */
export function pendingActionFromRequest(
  request: ReauthRequest,
): PendingReauthAction | null {
  const method = request.method.toUpperCase();
  const { path } = request;

  if (method === 'DELETE' && path === '/auth/me') {
    return { kind: 'delete-account' };
  }
  if (method === 'DELETE' && path === '/auth/password') {
    return { kind: 'remove-password' };
  }
  if (method === 'GET' && path === '/user/data-export') {
    return { kind: 'data-export' };
  }
  if (method === 'POST' && path === '/mfa/deactivate') {
    return { kind: 'deactivate-mfa' };
  }
  if (method === 'DELETE' && path === '/auth/google/unlink') {
    return { kind: 'unlink-google' };
  }
  if (method === 'DELETE' && path === '/auth/apple/unlink') {
    return { kind: 'unlink-apple' };
  }
  if (method === 'DELETE') {
    const match = PASSKEY_PATH.exec(path);
    if (match?.[1]) {
      return { kind: 'remove-passkey', id: decodeURIComponent(match[1]) };
    }
  }
  return null;
}

function isPendingReauthAction(value: unknown): value is PendingReauthAction {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  switch (candidate.kind) {
    case 'delete-account':
    case 'remove-password':
    case 'data-export':
    case 'deactivate-mfa':
    case 'unlink-google':
    case 'unlink-apple':
      return true;
    case 'remove-passkey':
      return typeof candidate.id === 'string' && candidate.id.length > 0;
    default:
      return false;
  }
}

export function rememberPendingReauth(
  action: PendingReauthAction,
  now = Date.now(),
): void {
  try {
    const entry: StoredPendingReauth = {
      action,
      expiresAt: now + MAX_AGE_MS,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Private browsing or blocked storage: the return toast asks to retry.
  }
}

export function clearPendingReauth(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/** Reads and removes the pending action if it is still within its window. */
export function consumePendingReauth(
  now = Date.now(),
): PendingReauthAction | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPendingReauth>;
    if (
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt < now ||
      !isPendingReauthAction(parsed.action)
    ) {
      return null;
    }
    return parsed.action;
  } catch {
    return null;
  }
}
