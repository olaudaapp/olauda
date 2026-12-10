import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPendingReauth,
  consumePendingReauth,
  pendingActionFromRequest,
  rememberPendingReauth,
} from './pendingReauth';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('pendingReauth', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps each protected endpoint to its resumable action', () => {
    expect(
      pendingActionFromRequest({ method: 'DELETE', path: '/auth/me' }),
    ).toEqual({ kind: 'delete-account' });
    expect(
      pendingActionFromRequest({ method: 'DELETE', path: '/auth/password' }),
    ).toEqual({ kind: 'remove-password' });
    expect(
      pendingActionFromRequest({ method: 'GET', path: '/user/data-export' }),
    ).toEqual({ kind: 'data-export' });
    expect(
      pendingActionFromRequest({ method: 'POST', path: '/mfa/deactivate' }),
    ).toEqual({ kind: 'deactivate-mfa' });
    expect(
      pendingActionFromRequest({
        method: 'DELETE',
        path: '/auth/google/unlink',
      }),
    ).toEqual({ kind: 'unlink-google' });
    expect(
      pendingActionFromRequest({
        method: 'DELETE',
        path: '/auth/apple/unlink',
      }),
    ).toEqual({ kind: 'unlink-apple' });
    expect(
      pendingActionFromRequest({ method: 'DELETE', path: '/passkeys/pk-123' }),
    ).toEqual({ kind: 'remove-passkey', id: 'pk-123' });
    expect(
      pendingActionFromRequest({ method: 'POST', path: '/other' }),
    ).toBeNull();
  });

  it('consumes a remembered action once and rejects expired entries', () => {
    rememberPendingReauth({ kind: 'remove-passkey', id: 'pk-1' }, 1_000);
    expect(consumePendingReauth(2_000)).toEqual({
      kind: 'remove-passkey',
      id: 'pk-1',
    });
    expect(consumePendingReauth(2_000)).toBeNull();

    rememberPendingReauth({ kind: 'data-export' }, 1_000);
    expect(consumePendingReauth(1_000 + 11 * 60 * 1000)).toBeNull();
  });

  it('clears a pending action when cancelled', () => {
    rememberPendingReauth({ kind: 'unlink-google' }, 1_000);
    clearPendingReauth();
    expect(consumePendingReauth(1_500)).toBeNull();
  });
});
