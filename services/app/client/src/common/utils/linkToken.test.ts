import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLinkToken, newLinkToken } from './linkToken';

describe('link tokens', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('are what the server accepts, and never the same', () => {
    const tokens = Array.from({ length: 200 }, newLinkToken);

    expect(tokens.every(isLinkToken)).toBe(true);
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it('skip the bytes that would favor some characters', () => {
    const bytes = [255, 232, ...Array.from({ length: 12 }, () => 57)];
    vi.stubGlobal('crypto', {
      getRandomValues: () => new Uint8Array([bytes.shift()!]),
    });

    expect(newLinkToken()).toBe('z'.repeat(12));
  });

  it.each([undefined, null, ['a'], 'abc', '0'.repeat(12), 'a'.repeat(13)])(
    'are told from %j',
    (value) => expect(isLinkToken(value)).toBe(false),
  );
});
