import { describe, expect, it } from 'vitest';
import { pickGreeting } from './greetings';

describe('pickGreeting', () => {
  it('counts a small group as much as a large one', () => {
    const groups = [['a'], ['b', 'c', 'd', 'e', 'f']];
    expect(pickGreeting(groups, null, () => 0.4)).toBe('a');
    expect(pickGreeting(groups, null, () => 0.6)).not.toBe('a');
  });

  it('never repeats the previous one while there is another', () => {
    for (const random of [0, 0.5, 0.99]) {
      expect(pickGreeting([['a', 'b']], 'a', () => random)).toBe('b');
      expect(pickGreeting([['a'], ['b']], 'a', () => random)).toBe('b');
    }
    expect(pickGreeting([['a']], 'a')).toBe('a');
  });

  it('has nothing to say without any', () => {
    expect(pickGreeting([], null)).toBeNull();
  });
});
