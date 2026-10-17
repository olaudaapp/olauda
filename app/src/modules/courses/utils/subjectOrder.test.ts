import { describe, expect, it } from 'vitest';
import { takenSubjectsFirst } from './subjectOrder';

const subject = (id: string, category: string) => ({ id, category });
const ids = (ordered: { id: string }[]) => ordered.map(({ id }) => id);

describe('takenSubjectsFirst', () => {
  it('moves enrolled subjects ahead of the others', () => {
    const subjects = [
      subject('art', 'elective'),
      subject('music', 'elective'),
      subject('choir', 'extra'),
    ];

    expect(ids(takenSubjectsFirst(subjects, new Set(['choir'])))).toEqual([
      'choir',
      'art',
      'music',
    ]);
  });

  it('counts subjects without a course choice as taken', () => {
    const subjects = [subject('art', 'elective'), subject('math', 'core')];

    expect(ids(takenSubjectsFirst(subjects, new Set()))).toEqual([
      'math',
      'art',
    ]);
  });

  it('keeps the order within taken and other subjects', () => {
    const subjects = [
      subject('a', 'mandatory'),
      subject('b', 'core'),
      subject('c', 'optional'),
      subject('d', 'core'),
      subject('e', 'zk'),
    ];

    expect(ids(takenSubjectsFirst(subjects, new Set(['a', 'e'])))).toEqual([
      'a',
      'b',
      'd',
      'e',
      'c',
    ]);
  });
});
