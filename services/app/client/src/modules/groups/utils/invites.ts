import type { RouteLocationNamedRaw } from 'vue-router';
import type { GroupInviteLog } from '@/modules/groups/types';

export const inviteStatuses = ['active', 'used', 'revoked', 'expired'] as const;
export type InviteStatus = (typeof inviteStatuses)[number];

export function inviteStatus(invite: GroupInviteLog, now: Date): InviteStatus {
  if (invite.usedAt) return 'used';
  if (invite.revokedAt) return 'revoked';
  if (!invite.token || Date.parse(invite.expiresAt) <= now.getTime())
    return 'expired';
  return 'active';
}

export function inviteRoute(token: string): RouteLocationNamedRaw {
  return { name: 'group-invite', params: { token } };
}

/*
 * A pending invite survives the login / registration flow so the user joins
 * its group as soon as they are authenticated: tapping the invite's button
 * while signed out already confirmed the join.
 *
 * localStorage (not sessionStorage) is used on purpose: registration involves
 * an email verification link that may open in another tab, and OAuth leaves
 * the app entirely.
 */
const STORAGE_KEY = 'olauda:pending-invite';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Mirrors the server's token format (32 random bytes, hex-encoded).
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

interface StoredInvite {
  token: string;
  savedAt: number;
}

function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && TOKEN_PATTERN.test(token);
}

export function savePendingInvite(token: string): void {
  if (!isValidToken(token)) return;
  try {
    const entry: StoredInvite = { token, savedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Storage unavailable (private mode, quota, disabled) – degrade silently.
  }
}

export function clearPendingInvite(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable – nothing to clear.
  }
}

function getPendingInvite(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const entry = JSON.parse(raw) as Partial<StoredInvite>;
    const expired =
      typeof entry.savedAt !== 'number' ||
      Date.now() - entry.savedAt > MAX_AGE_MS;

    if (expired || !isValidToken(entry.token)) {
      clearPendingInvite();
      return null;
    }
    return entry.token;
  } catch {
    clearPendingInvite();
    return null;
  }
}

/**
 * Returns the stored token and removes it (one-shot). When `onlyToken` is
 * given, leaves any other pending invite untouched so opening a different
 * invite link does not accept an earlier one instead.
 */
export function consumePendingInvite(onlyToken?: string): string | null {
  const token = getPendingInvite();
  if (!token || (onlyToken !== undefined && token !== onlyToken)) return null;
  clearPendingInvite();
  return token;
}
