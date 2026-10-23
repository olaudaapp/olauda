import { describe, expect, it } from 'vitest';
import { codeChallenge, randomUrlSafe } from './pkce';

describe('pkce', () => {
  it('derives the challenge of RFC 7636 appendix B', async () => {
    expect(
      await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('makes verifiers of the length and alphabet the RFC allows', () => {
    const verifier = randomUrlSafe();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomUrlSafe()).not.toBe(verifier);
  });
});
