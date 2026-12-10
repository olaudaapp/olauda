import { describe, expect, it } from 'vitest';
import type { Subject } from '@/modules/courses/stores/useSubjectStore';
import type { NoteSummary } from '@/modules/notes/types';
import {
  buildShelves,
  coursesOnShelf,
  hasTopic,
  noteDay,
  notesByMonth,
  ownShelfAddresses,
  promoteShelf,
  shelfKeyOf,
  shelfPrefill,
  sortShelvesByRecency,
  topicsOf,
  type ShelfContext,
} from './shelves';

function note(overrides: Partial<NoteSummary>): NoteSummary {
  return {
    id: crypto.randomUUID(),
    title: 'Note',
    subjectName: 'german',
    takesCourse: true,
    excerpt: '',
    attachmentCount: 0,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
    ...overrides,
  };
}

const german: Subject = {
  id: 'german',
  name: 'german',
  category: 'mandatory',
  isDalton: false,
  courses: [
    { id: 'gk1', name: 'GK 1', courseType: 'gk' },
    { id: 'gk2', name: 'GK 2', courseType: 'gk' },
    { id: 'lk1', name: 'LK 1', courseType: 'lk' },
  ],
};

const religion: Subject = {
  id: 'religion',
  name: 'Religion',
  category: 'elective',
  isDalton: false,
  courses: [
    { id: 'protestant', name: 'Evangelisch', courseType: null },
    { id: 'ethics', name: 'Ethik', courseType: null },
  ],
};

const math: Subject = {
  id: 'math',
  name: 'math',
  category: 'core',
  isDalton: false,
  courses: [],
};

const choir: Subject = {
  id: 'choir',
  name: 'Chor',
  category: 'extra',
  isDalton: false,
  courses: [{ id: 'choir-1', name: 'Chor', courseType: null }],
};

const abitur = (enrolled: string[] = []): ShelfContext => ({
  groupType: 'abitur',
  subjects: [german],
  enrolledCourseIds: new Set(enrolled),
});

const regular = (enrolled: string[] = []): ShelfContext => ({
  groupType: 'regular',
  subjects: [religion, math, choir],
  enrolledCourseIds: new Set(enrolled),
});

describe('shelfKeyOf', () => {
  it('gathers the courses of one level in an Abitur group', () => {
    const gk1 = note({
      subjectId: 'german',
      courseId: 'gk1',
      courseType: 'gk',
    });
    const gk2 = note({
      subjectId: 'german',
      courseId: 'gk2',
      courseType: 'gk',
    });
    const lk = note({ subjectId: 'german', courseId: 'lk1', courseType: 'lk' });

    expect(shelfKeyOf(gk1, abitur())).toBe('german:gk');
    expect(shelfKeyOf(gk2, abitur())).toBe(shelfKeyOf(gk1, abitur()));
    expect(shelfKeyOf(lk, abitur())).toBe('german:lk');
  });

  it('keeps the courses of a regular group apart', () => {
    const protestant = note({ subjectId: 'religion', courseId: 'protestant' });
    const ethics = note({ subjectId: 'religion', courseId: 'ethics' });

    expect(shelfKeyOf(protestant, regular())).toBe('religion:protestant');
    expect(shelfKeyOf(ethics, regular())).toBe('religion:ethics');
  });

  it('puts a note for the whole subject on the subject’s own shelf', () => {
    expect(shelfKeyOf(note({ subjectId: 'german' }), abitur())).toBe('german');
  });

  it('does not split subjects without a course to choose', () => {
    expect(
      shelfKeyOf(note({ subjectId: 'choir', courseId: 'choir-1' }), regular()),
    ).toBe('choir');
    expect(shelfKeyOf(note({ subjectId: 'math' }), regular())).toBe('math');
  });

  it('files subjects typed in by hand by their name in any case', () => {
    const typed = note({ subjectId: null, subjectName: ' Theater ' });
    const lower = note({ subjectId: null, subjectName: 'theater' });

    expect(shelfKeyOf(typed, regular())).toBe(shelfKeyOf(lower, regular()));
  });
});

describe('ownShelfAddresses', () => {
  it('offers the level of each course the member takes', () => {
    const keys = ownShelfAddresses(abitur(['gk2'])).map((address) =>
      shelfKeyOf(address, abitur()),
    );
    expect(keys).toEqual(['german:gk']);
  });

  it('offers subjects everybody attends and courses the member takes', () => {
    const keys = ownShelfAddresses(regular(['ethics', 'choir-1'])).map(
      (address) => shelfKeyOf(address, regular()),
    );
    expect(keys).toEqual(['religion:ethics', 'math', 'choir']);
  });

  it('leaves out an optional subject the member does not take', () => {
    const keys = ownShelfAddresses(regular(['ethics'])).map((address) =>
      shelfKeyOf(address, regular()),
    );
    expect(keys).not.toContain('choir');
  });
});

describe('buildShelves', () => {
  it('shows the member’s own shelves even while they are empty', () => {
    const shelves = buildShelves([], abitur(['lk1']));
    expect(shelves).toMatchObject([
      { key: 'german:lk', courseType: 'lk', isOwn: true, notes: [] },
    ]);
  });

  it('shares an Abitur shelf between the courses of a level', () => {
    const fromGk2 = note({
      subjectId: 'german',
      courseId: 'gk2',
      courseName: 'GK 2',
      courseType: 'gk',
    });
    const [shelf] = buildShelves([fromGk2], abitur(['gk1']));

    expect(shelf).toMatchObject({ key: 'german:gk', isOwn: true });
    expect(shelf?.notes).toEqual([fromGk2]);
    expect(coursesOnShelf(shelf!)).toEqual([{ id: 'gk2', name: 'GK 2' }]);
  });

  it('marks shelves of other courses as not the member’s', () => {
    const other = note({
      subjectId: 'religion',
      courseId: 'protestant',
      courseName: 'Evangelisch',
      takesCourse: false,
    });
    const shelves = buildShelves([other], regular(['ethics']));

    expect(
      shelves.find((shelf) => shelf.key === 'religion:protestant'),
    ).toMatchObject({ isOwn: false, courseName: 'Evangelisch' });
    expect(
      shelves.find((shelf) => shelf.key === 'religion:ethics'),
    ).toMatchObject({ isOwn: true, courseName: 'Ethik' });
  });

  it('keeps the order the notes came in', () => {
    const newer = note({ subjectId: 'math', title: 'Newer' });
    const older = note({ subjectId: 'math', title: 'Older' });
    const shelf = buildShelves([newer, older], regular()).find(
      ({ key }) => key === 'math',
    );
    expect(shelf?.notes.map(({ title }) => title)).toEqual(['Newer', 'Older']);
  });
});

describe('sortShelvesByRecency', () => {
  it('puts the shelf a note was last added to first', () => {
    const shelves = buildShelves(
      [
        note({ subjectName: 'art', createdAt: '2026-11-01T10:00:00Z' }),
        note({ subjectName: 'biology', createdAt: '2026-11-03T10:00:00Z' }),
        note({ subjectName: 'art', createdAt: '2026-11-02T10:00:00Z' }),
        note({ subjectName: 'chemistry', createdAt: '2026-11-02T10:00:00Z' }),
      ],
      regular(),
    );
    expect(
      sortShelvesByRecency(shelves).map(({ subjectName }) => subjectName),
    ).toEqual(['biology', 'art', 'chemistry', 'math']);
  });
});

describe('promoteShelf', () => {
  const shelves = sortShelvesByRecency(
    buildShelves(
      [
        note({ subjectName: 'art', createdAt: '2026-11-01T10:00:00Z' }),
        note({ subjectName: 'biology', createdAt: '2026-11-03T10:00:00Z' }),
        note({ subjectName: 'chemistry', createdAt: '2026-11-02T10:00:00Z' }),
      ],
      regular(),
    ),
  );

  it('moves the named shelf to the front without disturbing the rest', () => {
    expect(
      promoteShelf(shelves, 'custom:art').map(({ subjectName }) => subjectName),
    ).toEqual(['art', 'biology', 'chemistry', 'math']);
  });

  it('leaves the order alone when the shelf is already first or absent', () => {
    expect(
      promoteShelf(shelves, 'custom:biology').map(
        ({ subjectName }) => subjectName,
      ),
    ).toEqual(['biology', 'chemistry', 'art', 'math']);
    expect(
      promoteShelf(shelves, undefined).map(({ subjectName }) => subjectName),
    ).toEqual(['biology', 'chemistry', 'art', 'math']);
    expect(
      promoteShelf(shelves, 'missing').map(({ subjectName }) => subjectName),
    ).toEqual(['biology', 'chemistry', 'art', 'math']);
  });
});

describe('topics', () => {
  it('lists each topic once, as first spelt', () => {
    const notes = [
      note({ topic: 'Analysis' }),
      note({ topic: 'analysis ' }),
      note({ topic: null }),
      note({ topic: 'Stochastik' }),
    ];
    expect(topicsOf(notes)).toEqual(['Analysis', 'Stochastik']);
  });

  it('matches topics in any case', () => {
    expect(hasTopic({ topic: 'Lyrik' }, 'lyrik')).toBe(true);
    expect(hasTopic({ topic: null }, 'lyrik')).toBe(false);
  });
});

describe('notesByMonth', () => {
  it('dates a note by its lesson, or else by when it was written', () => {
    expect(
      noteDay({ lessonDate: '2026-10-05', createdAt: '2026-11-20T10:00:00Z' }),
    ).toEqual(new Date(2026, 9, 5));
    expect(
      noteDay({ lessonDate: null, createdAt: '2026-11-20T10:00:00' }),
    ).toEqual(new Date(2026, 10, 20));
  });

  it('groups the notes by month in their order', () => {
    const months = notesByMonth([
      note({ lessonDate: '2026-11-20' }),
      note({ lessonDate: '2026-11-02' }),
      note({ lessonDate: '2026-10-30' }),
    ]);
    expect(months.map(({ key, notes }) => [key, notes.length])).toEqual([
      ['2026-11', 2],
      ['2026-10', 1],
    ]);
  });
});

describe('shelfPrefill', () => {
  it('starts an Abitur note in the member’s own course of the level', () => {
    const [shelf] = buildShelves([], abitur(['gk2']));
    expect(shelfPrefill(shelf!, abitur(['gk2']))).toEqual({
      subjectId: 'german',
      courseId: 'gk2',
    });
  });

  it('falls back to the first course of the level', () => {
    const gk = note({ subjectId: 'german', courseId: 'gk2', courseType: 'gk' });
    const [shelf] = buildShelves([gk], abitur());
    expect(shelfPrefill(shelf!, abitur())).toEqual({
      subjectId: 'german',
      courseId: 'gk1',
    });
  });

  it('starts a regular note in the shelf’s course or its subject', () => {
    const shelves = buildShelves([], regular(['ethics']));
    const ethics = shelves.find(({ key }) => key === 'religion:ethics')!;
    const math = shelves.find(({ key }) => key === 'math')!;

    expect(shelfPrefill(ethics, regular())).toEqual({
      subjectId: 'religion',
      courseId: 'ethics',
    });
    expect(shelfPrefill(math, regular())).toEqual({ subjectId: 'math' });
  });
});
