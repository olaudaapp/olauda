import { describe, expect, it } from 'vitest';
import type { CourseNames } from '@/modules/courses/types';
import { courseOptionLabel, courseTypeHint } from './subjectLabels';

const t = (key: string) => key;
const te = () => false;

const inBerlin: CourseNames = { levels: 'kurs', hasZusatzkurse: true };
const inBavaria: CourseNames = {
  levels: 'anforderungsniveau',
  hasZusatzkurse: false,
};

describe('courseTypeHint', () => {
  it('goes by what the state calls the level', () => {
    expect(courseTypeHint('lk', inBerlin, t)).toBe(
      'courses.type_abbreviations.kurs.lk',
    );
    expect(courseTypeHint('lk', inBavaria, t)).toBe(
      'courses.type_abbreviations.anforderungsniveau.lk',
    );
  });

  it('names a Zusatzkurs only where there are any', () => {
    expect(courseTypeHint('zk', inBerlin, t)).toBe(
      'courses.type_abbreviations.zk',
    );
    expect(courseTypeHint('zk', inBavaria, t)).toBeUndefined();
    expect(
      courseOptionLabel(
        { name: 'Seminar', courseType: 'zk' },
        inBavaria,
        t,
        te,
      ),
    ).toBe('Seminar');
  });

  it('says nothing about a course without a type', () => {
    expect(courseTypeHint(null, inBerlin, t)).toBeUndefined();
  });
});
