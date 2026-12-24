import { describe, expect, it } from 'vitest';
import { continueVisit } from './visits';

const at = (time: string) => new Date(`2026-11-11T${time}:00Z`);

describe('continueVisit', () => {
  const first = continueVisit(null, 'me', at('10:00'));

  it('knows no earlier visit at first', () => {
    expect(first.previousSeenAt).toBeNull();
  });

  it('goes on through a short pause', () => {
    const later = continueVisit(first, 'me', at('10:20'));
    expect(later.startedAt).toBe(at('10:00').getTime());
    expect(later.previousSeenAt).toBeNull();
    // Measured from when it was last seen, not from its start.
    expect(continueVisit(later, 'me', at('10:45')).startedAt).toBe(
      later.startedAt,
    );
  });

  it('starts anew after a long one and remembers the last', () => {
    expect(continueVisit(first, 'me', at('15:00'))).toMatchObject({
      startedAt: at('15:00').getTime(),
      previousSeenAt: at('10:00').getTime(),
    });
  });

  it('forgets the visit of another account', () => {
    expect(continueVisit(first, 'you', at('15:00')).previousSeenAt).toBeNull();
  });
});
