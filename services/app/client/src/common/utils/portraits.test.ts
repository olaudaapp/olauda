import { describe, expect, it } from 'vitest';
import { dealPortrait } from './portraits';

const files = Array.from({ length: 40 }, (_, i) => `portrait-${i}.webp`);
const people = Array.from({ length: 8000 }, (_, i) => `person-${i}`);

describe('dealPortrait', () => {
  it('deals every portrait about equally often', () => {
    const counts = new Map(files.map((file) => [file, 0]));
    for (const person of people) {
      const file = dealPortrait(person, files)!;
      counts.set(file, counts.get(file)! + 1);
    }

    const share = people.length / files.length;
    expect(Math.min(...counts.values())).toBeGreaterThan(share * 0.7);
    expect(Math.max(...counts.values())).toBeLessThan(share * 1.3);
  });

  it('keeps everybody else’s portrait when one is dropped', () => {
    const [dropped, ...rest] = files;

    for (const person of people) {
      const before = dealPortrait(person, files);
      if (before !== dropped) expect(dealPortrait(person, rest)).toBe(before);
    }
  });
});
