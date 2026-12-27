import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canManageInvites,
  clearPendingInvite,
  consumePendingInvite,
  invitesByCreator,
  isActiveInvite,
  isGroupLink,
  savePendingInvite,
} from './invites';

const TOKEN_A = 'a'.repeat(12);
const TOKEN_B = 'b'.repeat(12);

describe('invite links', () => {
  it('are active until they expire or the server withholds the token', () => {
    const invite = { token: TOKEN_A, expiresAt: '2026-03-08T10:00:00Z' };
    const expiry = new Date(invite.expiresAt);

    expect(isActiveInvite(invite, new Date(expiry.getTime() - 1))).toBe(true);
    expect(isActiveInvite(invite, expiry)).toBe(false);
    expect(isActiveInvite({ ...invite, token: null }, new Date(0))).toBe(false);
  });

  it('are the group link when they let more than one person in', () => {
    expect(isGroupLink({ maxUses: 1 })).toBe(false);
    expect(isGroupLink({ maxUses: 50 })).toBe(true);
  });

  it('are gathered by who created them', () => {
    const invite = (id: string, createdBy: string | null) => ({
      id,
      createdBy,
      createdByName: createdBy && `Name of ${createdBy}`,
      createdByAvatarUrl: createdBy && `${createdBy}.jpg`,
      createdAt: '2026-03-01T10:00:00Z',
      expiresAt: '2026-03-08T10:00:00Z',
      maxUses: 1,
      useCount: 0,
    });

    expect(
      invitesByCreator([
        invite('1', 'ada'),
        invite('2', null),
        invite('3', 'ada'),
      ]),
    ).toEqual([
      {
        userId: 'ada',
        name: 'Name of ada',
        picture: 'ada.jpg',
        inviteIds: ['1', '3'],
      },
      { userId: null, name: null, picture: null, inviteIds: ['2'] },
    ]);
  });

  it('are managed only by those who can also remove members', () => {
    expect(canManageInvites(['invite_members', 'moderate_members'])).toBe(true);
    expect(canManageInvites(['invite_members'])).toBe(false);
    expect(canManageInvites(['moderate_members'])).toBe(false);
  });
});

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  };
}

describe('pending invite storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });

  it('consumes a saved token once', () => {
    savePendingInvite(TOKEN_A);
    expect(consumePendingInvite()).toBe(TOKEN_A);
    expect(consumePendingInvite()).toBeNull();
  });

  it('ignores malformed tokens', () => {
    for (const token of ['not-a-valid-token', '0'.repeat(12), 'a'.repeat(13)]) {
      savePendingInvite(token);
      expect(consumePendingInvite()).toBeNull();
    }
  });

  it('still takes the longer tokens of links shared earlier', () => {
    const token = '0a'.repeat(32);
    savePendingInvite(token);
    expect(consumePendingInvite()).toBe(token);
  });

  it('only consumes a matching token when onlyToken is given', () => {
    savePendingInvite(TOKEN_A);

    expect(consumePendingInvite(TOKEN_B)).toBeNull();
    expect(consumePendingInvite(TOKEN_A)).toBe(TOKEN_A);
    expect(consumePendingInvite()).toBeNull();
  });

  it('forgets a cleared token', () => {
    savePendingInvite(TOKEN_A);
    clearPendingInvite();
    expect(consumePendingInvite()).toBeNull();
  });
});
