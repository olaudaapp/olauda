import { describe, expect, it } from 'vitest';
import type { Subject } from '@/modules/courses/types';
import { courseSelections, NO_COURSE } from './courseSelections';

const subject = (
  id: string,
  category: Subject['category'],
  courseIds: string[],
): Subject => ({
  id,
  name: id,
  category,
  isDalton: false,
  courses: courseIds.map((courseId) => ({ id: courseId, name: courseId })),
});

const french = subject('french', 'elective', ['f-a', 'f-b']);
const choir = subject('choir', 'extra', ['c-a', 'c-b']);
const saved = [
  { subjectId: 'french', courseId: 'f-a' },
  { subjectId: 'choir', courseId: 'c-a' },
];

describe('the courses a form shows', () => {
  it('starts from the saved courses, else the default', () => {
    expect(courseSelections([french, choir], saved)).toEqual({
      french: 'f-a',
      choir: 'c-a',
    });
    expect(courseSelections([french, choir], [])).toEqual({
      french: '',
      choir: NO_COURSE,
    });
  });

  it('keeps what was picked while it is still offered', () => {
    const picked = { french: 'f-b', choir: NO_COURSE };

    expect(courseSelections([french, choir], saved, picked)).toEqual(picked);
  });

  it('replaces a pick whose course is gone', () => {
    const picked = { french: 'f-b', choir: 'c-b' };
    const changed = [
      subject('french', 'elective', ['f-a']),
      subject('choir', 'extra', ['c-c']),
    ];

    expect(courseSelections(changed, saved, picked)).toEqual({
      french: 'f-a',
      choir: NO_COURSE,
    });
  });

  it('asks again where a subject can no longer be left out', () => {
    const required = subject('choir', 'elective', ['c-a', 'c-b']);

    expect(courseSelections([required], [], { choir: NO_COURSE })).toEqual({
      choir: '',
    });
  });

  it('follows the subjects that are there', () => {
    const art = subject('art', 'extra', ['a-a']);

    expect(courseSelections([art], saved, { french: 'f-b' })).toEqual({
      art: NO_COURSE,
    });
  });
});
