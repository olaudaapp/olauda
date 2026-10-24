import { describe, expect, it } from 'vitest';
import { linkOutcome } from './accountActions';

describe('account action outcomes', () => {
  it('come back in a link', () => {
    const url = new URL(
      'https://app.example.com/settings?tab=security&accountAction=passkey&outcome=done',
    );
    expect(linkOutcome(url)).toEqual({ action: 'passkey', outcome: 'done' });
  });

  it('are absent from any other link', () => {
    expect(linkOutcome(new URL('https://app.example.com/?code=1'))).toBeNull();
    expect(
      linkOutcome(
        new URL('https://app.example.com/?accountAction=passkey&outcome=x'),
      ),
    ).toBeNull();
  });
});
