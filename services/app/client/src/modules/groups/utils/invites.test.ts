import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPendingInvite,
  consumePendingInvite,
  savePendingInvite,
} from './invites';

const TOKEN_A = 'a'.repeat(64);
const TOKEN_B = 'b'.repeat(64);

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
    savePendingInvite('not-a-valid-token');
    expect(consumePendingInvite()).toBeNull();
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
