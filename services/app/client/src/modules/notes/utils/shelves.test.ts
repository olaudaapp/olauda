import { describe, expect, it } from 'vitest';
import type { Subject } from '@/modules/courses/types';
import type { NoteSummary } from '@/modules/notes/types';
import {
  buildShelves,
  hasTopic,
  noteDay,
  notesByMonth,
  openShelf,
  openShelfOfCourse,
  ownShelfAddresses,
  promoteShelf,
  shelfKeyOf,
  shelfPrefill,
  sortShelvesByRecency,
  subjectPrefill,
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

const fromGk1 = note({
  subjectId: 'german',
  courseId: 'gk1',
  courseName: 'GK 1',
  courseType: 'gk',
});
const fromGk2 = note({
  subjectId: 'german',
  courseId: 'gk2',
  courseName: 'GK 2',
  courseType: 'gk',
  takesCourse: false,
});
const fromLk1 = note({
  subjectId: 'german',
  courseId: 'lk1',
  courseName: 'LK 1',
  courseType: 'lk',
  takesCourse: false,
});

/** The German GK shelf, holding a note of each of its two courses. */
const gkShelf = (enrolled: string[] = []) =>
  buildShelves([fromGk2, fromGk1], abitur(enrolled)).find(
    ({ key }) => key === 'german:gk',
  )!;

describe('shelfKeyOf', () => {
  it('gathers the courses of one level in an Abitur group', () => {
    const keyOf = (courseId: string, courseType: 'gk' | 'lk') =>
      shelfKeyOf(note({ subjectId: 'german', courseId, courseType }), abitur());

    expect(keyOf('gk1', 'gk')).toBe('german:gk');
    expect(keyOf('gk2', 'gk')).toBe('german:gk');
    expect(keyOf('lk1', 'lk')).toBe('german:lk');
  });

  it('keeps an Abitur course without a level to itself', () => {
    const unlevelled = note({ subjectId: 'german', courseId: 'gk1' });
    expect(shelfKeyOf(unlevelled, abitur())).toBe('german:gk1');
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
  it('offers the level of the Abitur course the member takes', () => {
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
      {
        key: 'german:lk',
        level: 'lk',
        courses: [{ id: 'lk1', name: 'LK 1', isOwn: true }],
        isOwn: true,
        notes: [],
      },
    ]);
  });

  it('puts the courses of a level on one shelf, marking the member’s', () => {
    const shelves = buildShelves([fromGk2, fromLk1], abitur(['gk1']));

    expect(shelves).toMatchObject([
      {
        key: 'german:gk',
        isOwn: true,
        courses: [
          { id: 'gk1', isOwn: true },
          { id: 'gk2', isOwn: false },
        ],
        notes: [fromGk2],
      },
      {
        key: 'german:lk',
        isOwn: false,
        courses: [{ id: 'lk1', isOwn: false }],
        notes: [fromLk1],
      },
    ]);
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
    ).toMatchObject({ isOwn: false, courses: [{ name: 'Evangelisch' }] });
    expect(
      shelves.find((shelf) => shelf.key === 'religion:ethics'),
    ).toMatchObject({ isOwn: true, courses: [{ name: 'Ethik' }] });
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

  it('goes by the notes of the member’s own course', () => {
    const shelves = buildShelves(
      [
        { ...fromGk2, createdAt: '2026-11-05T10:00:00Z' },
        { ...fromGk1, createdAt: '2026-11-01T10:00:00Z' },
        note({ subjectName: 'biology', createdAt: '2026-11-03T10:00:00Z' }),
      ],
      abitur(['gk1']),
    );
    expect(
      sortShelvesByRecency(shelves).map(({ subjectName }) => subjectName),
    ).toEqual(['biology', 'german']);
  });
});

describe('openShelf', () => {
  it('opens on the member’s own course', () => {
    expect(openShelf(gkShelf(['gk1']))).toMatchObject({
      course: { id: 'gk1' },
      notes: [fromGk1],
    });
  });

  it('opens on the member’s own course even without notes', () => {
    const shelf = buildShelves([fromGk2], abitur(['gk1']))[0]!;
    expect(openShelf(shelf)).toMatchObject({
      course: { id: 'gk1' },
      notes: [],
    });
  });

  it('opens on every course for a member who takes none of them', () => {
    expect(openShelf(gkShelf())).toMatchObject({
      course: null,
      notes: [fromGk2, fromGk1],
    });
  });

  it('shows the course asked for, or all of them', () => {
    const shelf = gkShelf(['gk1']);
    expect(openShelf(shelf, 'gk2').notes).toEqual([fromGk2]);
    expect(openShelf(shelf, null).notes).toEqual([fromGk2, fromGk1]);
  });

  it('falls back to how it opens when the course asked for is gone', () => {
    expect(openShelf(gkShelf(['gk1']), 'gone').course?.id).toBe('gk1');
  });

  it('names the only course there is, also when asked for all', () => {
    const shelf = buildShelves([fromLk1], abitur())[0]!;
    expect(openShelf(shelf).course?.id).toBe('lk1');
    expect(openShelf(shelf, null).course?.id).toBe('lk1');
  });
});

describe('openShelfOfCourse', () => {
  it('never stands in another course for one without notes', () => {
    const shelf = buildShelves([fromGk1], abitur(['gk1']))[0]!;
    expect(openShelfOfCourse(shelf, 'gk1')?.notes).toEqual([fromGk1]);
    expect(openShelfOfCourse(shelf, 'gk2')).toBeUndefined();
  });

  it('shows all notes of a subject not told apart by course', () => {
    const shelf = buildShelves(
      [note({ subjectId: 'choir', courseId: 'choir-1' })],
      regular(),
    ).find(({ key }) => key === 'choir')!;
    expect(openShelfOfCourse(shelf, 'choir-1')).toMatchObject({
      course: null,
      notes: shelf.notes,
    });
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
  it('starts a note in the course on screen, also one of another teacher', () => {
    expect(shelfPrefill(openShelf(gkShelf(['gk1']), 'gk2'))).toEqual({
      subjectId: 'german',
      courseId: 'gk2',
    });
  });

  it('starts a note in the member’s own course while all are on screen', () => {
    expect(shelfPrefill(openShelf(gkShelf(['gk1']), null))).toEqual({
      subjectId: 'german',
      courseId: 'gk1',
    });
  });

  it('leaves the course open for a member who takes none of them', () => {
    expect(shelfPrefill(openShelf(gkShelf()))).toEqual({ subjectId: 'german' });
  });

  it('starts a note for the whole subject without a course', () => {
    const math = buildShelves([], regular()).find(({ key }) => key === 'math')!;
    expect(shelfPrefill(openShelf(math))).toEqual({ subjectId: 'math' });
  });

  it('starts a note for a subject typed in by hand with its name', () => {
    const chess = note({ subjectId: null, subjectName: 'Schach' });
    const shelf = buildShelves([chess], regular()).find(
      ({ subjectId }) => !subjectId,
    )!;
    expect(shelfPrefill(openShelf(shelf))).toEqual({ customSubject: 'Schach' });
  });
});

describe('subjectPrefill', () => {
  it('continues a note in its subject and course', () => {
    expect(
      subjectPrefill({
        subjectId: 'german',
        subjectName: 'german',
        courseId: 'gk1',
      }),
    ).toEqual({ subjectId: 'german', courseId: 'gk1' });
    expect(
      subjectPrefill({
        subjectId: 'math',
        subjectName: 'math',
        courseId: null,
      }),
    ).toEqual({ subjectId: 'math' });
  });

  it('continues a note whose subject was typed in by hand', () => {
    expect(subjectPrefill({ subjectId: null, subjectName: 'Schach' })).toEqual({
      customSubject: 'Schach',
    });
  });
});
