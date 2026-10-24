import { describe, expect, it } from 'vitest';
import { linkOutcome, messageOutcome } from './accountActions';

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

  it('come only from the page’s own message', () => {
    expect(
      messageOutcome({
        type: 'olauda:account-action',
        action: 'confirm',
        outcome: 'cancelled',
      }),
    ).toBe('cancelled');
    expect(messageOutcome({ type: 'other', outcome: 'done' })).toBeNull();
    expect(messageOutcome('done')).toBeNull();
    expect(messageOutcome(null)).toBeNull();
  });
});
