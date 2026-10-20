import { describe, expect, it } from 'vitest';
import { eventStreamUrl } from './eventStream';

describe('eventStreamUrl', () => {
  it('leads to a stream without parameters as named', () => {
    expect(eventStreamUrl('/events/public')).toBe('/events/public');
  });

  it('fills in and encodes the path parameters', () => {
    expect(eventStreamUrl('/invites/{token}/events', { token: 'a/b c' })).toBe(
      '/invites/a%2Fb%20c/events',
    );
  });
});
