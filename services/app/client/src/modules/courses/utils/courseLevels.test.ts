import { describe, expect, it } from 'vitest';
import type { Subject } from '@/modules/courses/types';
import {
  courseLevelsOf,
  initialCourseLevels,
  withPickedLevels,
} from './courseLevels';
import {
  createCourseResolver,
  initialCoursePicks,
  pruneCoursePicks,
} from './courseResolution';

function subject(
  id: string,
  category: Subject['category'],
  courses: { id: string; courseType: 'gk' | 'lk' | 'zk' }[],
): Subject {
  return {
    id,
    name: id,
    category,
    isDalton: false,
    courses: courses.map((c) => ({
      id: c.id,
      name: c.id,
      courseType: c.courseType,
    })),
  };
}

describe('course setup prefill', () => {
  const math = subject('math', 'mandatory', [
    { id: 'm-gk1', courseType: 'gk' },
    { id: 'm-gk2', courseType: 'gk' },
    { id: 'm-lk1', courseType: 'lk' },
  ]);
  const bio = subject('bio', 'optional', [
    { id: 'b-gk1', courseType: 'gk' },
    { id: 'b-lk1', courseType: 'lk' },
  ]);
  const hist = subject('hist', 'zk', [{ id: 'h-zk1', courseType: 'zk' }]);
  const subjects = [math, bio, hist];
  const levelOptions = new Map(subjects.map((s) => [s.id, courseLevelsOf(s)]));

  it('uses defaults for a fresh setup with no enrollments', () => {
    expect(initialCourseLevels(subjects, levelOptions, [], false)).toEqual({
      math: 'gk',
      bio: 'no',
      hist: 'no',
    });
  });

  it('pre-fills levels from saved enrollments and leaves unchosen optionals off', () => {
    expect(
      initialCourseLevels(
        subjects,
        levelOptions,
        [
          { subjectId: 'math', courseId: 'm-lk1' },
          { subjectId: 'hist', courseId: 'h-zk1' },
        ],
        true,
      ),
    ).toEqual({
      math: 'lk',
      bio: 'no',
      hist: 'yes',
    });
  });

  it('keeps a chosen level while the subject offers it', () => {
    const levels = { math: 'gk', bio: 'no' } as const;

    expect(
      withPickedLevels(levels, levelOptions, { math: 'lk', gone: 'lk' }),
    ).toEqual({ math: 'lk', bio: 'no' });
    expect(withPickedLevels(levels, levelOptions, { math: 'no' })).toEqual(
      levels,
    );
  });

  it('seeds non-conflicting schedule picks and prunes stale ones when levels change', () => {
    const candidates = new Map<string, string[]>([
      ['math', ['m-gk1', 'm-gk2']],
      ['bio', ['b-gk1']],
    ]);
    const lessons = [
      { courseId: 'm-gk1', day: 1, slot: 1, duration: 2 },
      { courseId: 'm-gk2', day: 2, slot: 1, duration: 2 },
      { courseId: 'b-gk1', day: 3, slot: 1, duration: 2 },
    ];
    const resolver = createCourseResolver(candidates, lessons);

    const picks = initialCoursePicks(resolver, candidates, [
      { subjectId: 'math', courseId: 'm-gk2' },
      { subjectId: 'bio', courseId: 'b-gk1' },
    ]);
    // Bio has only one candidate so it is locked, not added as a pick.
    expect([...picks]).toEqual([['math', 'm-gk2']]);

    const changedCandidates = new Map<string, string[]>([
      ['math', ['m-lk1']],
      ['bio', ['b-gk1']],
    ]);
    expect([...pruneCoursePicks(picks, changedCandidates)]).toEqual([]);
  });
});
