import type { RouteLocationNamedRaw } from 'vue-router';
import type { GroupInviteLog, PermissionKey } from '@/modules/groups/types';

/** The group's link for everyone, as opposed to one that works once. */
export function isGroupLink(invite: Pick<GroupInviteLog, 'maxUses'>): boolean {
  return invite.maxUses > 1;
}

/** Whether a link still lets people in; the server keeps its token to itself after that. */
export function isActiveInvite(
  invite: Pick<GroupInviteLog, 'token' | 'expiresAt'>,
  now: Date,
): boolean {
  return !!invite.token && Date.parse(invite.expiresAt) > now.getTime();
}

export interface InviteCreator {
  /** `null` stands for everyone whose account is gone. */
  userId: string | null;
  name: string | null;
  picture: string | null;
  inviteIds: string[];
}

/**
 * The links for one person look all the same, so who created them is the only
 * thing to tell them apart by.
 */
export function invitesByCreator(
  invites: readonly GroupInviteLog[],
): InviteCreator[] {
  const creators = new Map<string | null, InviteCreator>();
  for (const invite of invites) {
    const { id, createdBy, createdByName, createdByAvatarUrl } = invite;
    const userId = createdBy ?? null;
    const creator = creators.get(userId);
    if (creator) creator.inviteIds.push(id);
    else {
      creators.set(userId, {
        userId,
        name: createdByName ?? null,
        picture: createdByAvatarUrl ?? null,
        inviteIds: [id],
      });
    }
  }
  return [...creators.values()];
}

/**
 * Mirrors the server: a link that lets many people in takes the right to
 * remove them again on top of the one to invite.
 */
export function canManageInvites(
  permissions: readonly PermissionKey[],
): boolean {
  return (
    permissions.includes('invite_members') &&
    permissions.includes('moderate_members')
  );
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
// Mirrors the server's token format. The 64 hex digits are those of invites
// from before tokens got shorter; the server's `invite_token.rs` says when they go.
const TOKEN_PATTERN = /^(?:[1-9A-HJ-NP-Za-km-z]{12}|[0-9a-f]{64})$/;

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
