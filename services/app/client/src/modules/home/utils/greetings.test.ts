import { describe, expect, it } from 'vitest';
import { pickLine } from './greetings';

describe('pickLine', () => {
  it('counts a small group as much as a large one', () => {
    const groups = [['a'], ['b', 'c', 'd', 'e', 'f']];
    expect(pickLine(groups, null, () => 0.4)).toBe('a');
    expect(pickLine(groups, null, () => 0.6)).not.toBe('a');
  });

  it('never repeats the previous one while there is another', () => {
    for (const random of [0, 0.5, 0.99]) {
      expect(pickLine([['a', 'b']], 'a', () => random)).toBe('b');
      expect(pickLine([['a'], ['b']], 'a', () => random)).toBe('b');
    }
    expect(pickLine([['a']], 'a')).toBe('a');
  });

  it('has nothing to say without any', () => {
    expect(pickLine([], null)).toBeNull();
  });
});
