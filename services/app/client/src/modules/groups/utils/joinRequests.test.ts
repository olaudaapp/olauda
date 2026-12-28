import { describe, expect, it } from 'vitest';
import {
  confirmedJoinRequest,
  currentJoinRequests,
  withJoinRequest,
  type OwnJoinRequest,
} from './joinRequests';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-28T10:00:00Z');

const request = (
  groupId: string,
  change: Partial<OwnJoinRequest> = {},
): OwnJoinRequest => ({
  groupId,
  token: `token-${groupId}`,
  secret: `secret-${groupId}`,
  isSent: true,
  createdAt: NOW,
  ...change,
});

describe('requests to join made on this device', () => {
  it('are one for each group', () => {
    const [a, b] = [request('a'), request('b')];
    const again = request('a', { token: 'new' });

    expect(withJoinRequest([a, b], again)).toEqual([b, again]);
  });

  it('go once they can no longer lead into a group', () => {
    const late = request('late', { createdAt: NOW - 14 * DAY + 1 });
    const over = request('over', { createdAt: NOW - 14 * DAY });

    expect(currentJoinRequests([late, over], NOW)).toEqual([late]);
  });

  it('join after signing in only if the person chose to, within a day', () => {
    const chosen = request('a', { confirmedAt: NOW - DAY + 1 });

    expect(confirmedJoinRequest([request('b'), chosen], NOW)).toBe(chosen);
    expect(confirmedJoinRequest([request('b')], NOW)).toBeUndefined();
    expect(confirmedJoinRequest([chosen], NOW + 1)).toBeUndefined();
  });
});
