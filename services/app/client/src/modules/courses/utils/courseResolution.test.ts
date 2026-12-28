import { describe, expect, it } from 'vitest';
import type { AbWeek } from '@/modules/schedule/types';
import { createCourseResolver } from './courseResolution';

const candidates = new Map([
  ['math', ['m1', 'm2']],
  ['art', ['a1', 'a2']],
]);

/** The state of the first art course once the first math course is picked. */
function artState(mathWeek: AbWeek | null, artWeek: AbWeek | null) {
  const { resolve } = createCourseResolver(candidates, [
    { courseId: 'm1', day: 1, slot: 1, duration: 2, abWeek: mathWeek },
    { courseId: 'a1', day: 1, slot: 2, abWeek: artWeek },
  ]);
  return resolve(new Map([['math', 'm1']])).states.get('a1');
}

describe('createCourseResolver', () => {
  it('rules out a course that meets at the same time', () => {
    expect(artState(null, null)).toBe('excluded');
    expect(artState('A', null)).toBe('excluded');
    expect(artState('B', 'B')).toBe('excluded');
  });

  it('allows courses that take turns in A and B weeks', () => {
    expect(artState('A', 'B')).toBe('open');
  });
});
