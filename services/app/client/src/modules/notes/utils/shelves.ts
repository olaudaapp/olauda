import {
  courseSelectionFor,
  subjectNeedsCourseChoice,
  usesCourseTypes,
  type CourseType,
  type Subject,
} from '@/modules/courses/types';
import type { GroupType } from '@/modules/groups/types';
import type { NotePrefill, NoteSummary } from '@/modules/notes/types';

/** Without the other courses of the member's levels, which the library also holds. */
export const notesOfMember = (
  notes: NoteSummary[],
  isPersonalized: boolean,
): NoteSummary[] =>
  isPersonalized ? notes.filter(({ takesCourse }) => takesCourse) : notes;

/** Where in the library a note belongs. */
export type ShelfAddress = Pick<
  NoteSummary,
  'subjectId' | 'subjectName' | 'courseId' | 'courseName' | 'courseType'
>;

export interface ShelfCourse {
  id: string;
  name: string;
  /** The member takes it. */
  isOwn: boolean;
}

/**
 * The notes of one subject that a card of the library stands for: in a regular
 * group those of one course, since its courses (such as the electives of a
 * subject) cover different ground; in an Abitur group those of one level,
 * since its GK courses of a subject do cover the same ground. Each of them has
 * its own teacher and order of topics though, so they are read one course at a
 * time ({@link ShelfView}).
 */
export interface NoteShelf {
  key: string;
  subjectId: string | null;
  /** A `courses.subjects.*` key or the name typed in. */
  subjectName: string;
  /** The level of the shelf's courses, in an Abitur group. */
  level: CourseType | null;
  /**
   * The courses with notes on the shelf, and the member's own even without.
   * None where the whole subject shares its notes.
   */
  courses: ShelfCourse[];
  /** The member takes a course of the shelf, or its whole subject. */
  isOwn: boolean;
  /** The notes of every course, the latest lesson first. */
  notes: NoteSummary[];
}

/** A shelf as it is read. */
export interface ShelfView {
  shelf: NoteShelf;
  /** The course whose notes show, or null for those of the whole shelf. */
  course: ShelfCourse | null;
  /** The latest lesson first. */
  notes: NoteSummary[];
}

export interface ShelfContext {
  groupType: GroupType;
  subjects: readonly Subject[];
  /** The courses the member takes in the group. */
  enrolledCourseIds: ReadonlySet<string>;
}

type ShelfKeyContext = Pick<ShelfContext, 'groupType' | 'subjects'>;

const CUSTOM_PREFIX = 'custom:';

/**
 * Whether a subject's notes split by course at all. Where everybody attends
 * the subject together, or a single course leaves nothing to choose, they
 * share one shelf, whatever course a note names.
 */
function splitsByCourse(subject: Subject | undefined): boolean {
  if (!subject) return true;
  return subjectNeedsCourseChoice(subject.category, subject.courses.length);
}

/** The course that tells a note apart from others of its subject, if any. */
function distinctCourseId(
  { subjectId, courseId }: ShelfAddress,
  subjects: readonly Subject[],
): string | null {
  if (!courseId) return null;
  const subject = subjects.find(({ id }) => id === subjectId);
  return splitsByCourse(subject) ? courseId : null;
}

/** Stable, so a shelf keeps its link while notes come and go. */
export function shelfKeyOf(
  address: ShelfAddress,
  { groupType, subjects }: ShelfKeyContext,
): string {
  if (!address.subjectId) {
    return `${CUSTOM_PREFIX}${address.subjectName.trim().toLowerCase()}`;
  }
  const courseId = distinctCourseId(address, subjects);
  if (!courseId) return address.subjectId;
  // A course without a level, as after switching the group type, keeps
  // its notes to itself.
  const section = usesCourseTypes(groupType)
    ? (address.courseType ?? courseId)
    : courseId;
  return `${address.subjectId}:${section}`;
}

function emptyShelf(
  address: ShelfAddress,
  { groupType, subjects }: ShelfKeyContext,
): NoteShelf {
  const hasLevel =
    usesCourseTypes(groupType) && !!distinctCourseId(address, subjects);
  const subject = subjects.find(({ id }) => id === address.subjectId);
  return {
    key: shelfKeyOf(address, { groupType, subjects }),
    subjectId: address.subjectId ?? null,
    subjectName: subject?.name ?? address.subjectName,
    level: hasLevel ? (address.courseType ?? null) : null,
    courses: [],
    isOwn: false,
    notes: [],
  };
}

/** The shelves of the courses the member takes, which they write to most. */
export function ownShelfAddresses({
  subjects,
  enrolledCourseIds,
}: Pick<ShelfContext, 'subjects' | 'enrolledCourseIds'>): ShelfAddress[] {
  return subjects.flatMap((subject): ShelfAddress[] => {
    const whole: ShelfAddress = {
      subjectId: subject.id,
      subjectName: subject.name,
      courseId: null,
      courseName: null,
      courseType: null,
    };
    const taken = subject.courses.filter(({ id }) => enrolledCourseIds.has(id));

    if (!splitsByCourse(subject)) {
      const attendsAll =
        subject.courses.length === 0 ||
        courseSelectionFor(subject.category) === 'none';
      return attendsAll || taken.length > 0 ? [whole] : [];
    }
    return taken.map((course) => ({
      ...whole,
      courseId: course.id,
      courseName: course.name,
      courseType: course.courseType ?? null,
    }));
  });
}

/**
 * The library: every shelf that holds notes, and the member's own shelves
 * even while empty, so they know where a note of their courses goes.
 */
export function buildShelves(
  notes: readonly NoteSummary[],
  context: ShelfContext,
): NoteShelf[] {
  const shelves = new Map<string, NoteShelf>();
  /** The shelf at the address, with the address's course on it. */
  const shelfAt = (address: ShelfAddress) => {
    const key = shelfKeyOf(address, context);
    let shelf = shelves.get(key);
    if (!shelf) {
      shelf = emptyShelf(address, context);
      shelves.set(key, shelf);
    }
    const courseId = distinctCourseId(address, context.subjects);
    if (courseId && !shelf.courses.some(({ id }) => id === courseId)) {
      shelf.courses.push({
        id: courseId,
        name: address.courseName ?? '',
        isOwn: context.enrolledCourseIds.has(courseId),
      });
    }
    return shelf;
  };

  for (const address of ownShelfAddresses(context)) {
    shelfAt(address).isOwn = true;
  }
  for (const note of notes) {
    const shelf = shelfAt(note);
    shelf.notes.push(note);
    if (note.takesCourse) shelf.isOwn = true;
  }
  return [...shelves.values()];
}

function viewShelf(shelf: NoteShelf, course: ShelfCourse | null): ShelfView {
  return {
    shelf,
    course,
    notes: course
      ? shelf.notes.filter(({ courseId }) => courseId === course.id)
      : shelf.notes,
  };
}

/**
 * The shelf as it opens: on the course asked for, or with null on all of them.
 * Without a course it knows, on the member's own, and for a member who takes
 * none of them on all.
 */
export function openShelf(
  shelf: NoteShelf,
  courseId?: string | null,
): ShelfView {
  const { courses } = shelf;
  if (courses.length === 1) return viewShelf(shelf, courses[0]!);
  if (courseId === null) return viewShelf(shelf, null);
  const course =
    courses.find(({ id }) => id === courseId) ??
    courses.find(({ isOwn }) => isOwn) ??
    null;
  return viewShelf(shelf, course);
}

/**
 * The notes of exactly the course on the shelf, or undefined while it has
 * none there. A shelf not told apart by course shows all of its notes.
 */
export function openShelfOfCourse(
  shelf: NoteShelf,
  courseId: string | null | undefined,
): ShelfView | undefined {
  if (shelf.courses.length === 0) return viewShelf(shelf, null);
  const course = shelf.courses.find(({ id }) => id === courseId);
  return course && viewShelf(shelf, course);
}

/** When a note was last added to what the shelf opens on, in ISO format. */
function latestNoteAt(shelf: NoteShelf): string {
  return openShelf(shelf).notes.reduce(
    (latest, { createdAt }) => (createdAt > latest ? createdAt : latest),
    '',
  );
}

/**
 * The shelves a note was last added to first. Ties keep their order, so
 * empty shelves stay as they were sorted before.
 */
export function sortShelvesByRecency(
  shelves: readonly NoteShelf[],
): NoteShelf[] {
  return shelves.toSorted((a, b) =>
    latestNoteAt(b).localeCompare(latestNoteAt(a)),
  );
}

/** Moves the shelf with `key` to the front, keeping the rest in order. */
export function promoteShelf(
  shelves: readonly NoteShelf[],
  key: string | undefined,
): NoteShelf[] {
  if (!key) return [...shelves];
  const index = shelves.findIndex((shelf) => shelf.key === key);
  if (index <= 0) return [...shelves];
  const featured = shelves[index];
  if (!featured) return [...shelves];
  return [featured, ...shelves.slice(0, index), ...shelves.slice(index + 1)];
}

/**
 * The topics of the notes, the one used last first; spelt as first written,
 * however later notes capitalise it.
 */
export function topicsOf(notes: readonly NoteSummary[]): string[] {
  const topics = new Map<string, string>();
  for (const note of notes) {
    const topic = note.topic?.trim();
    if (!topic) continue;
    const key = topic.toLowerCase();
    if (!topics.has(key)) topics.set(key, topic);
  }
  return [...topics.values()];
}

/** Whether a note is filed under `topic`, which matches in any case. */
export function hasTopic(
  note: Pick<NoteSummary, 'topic'>,
  topic: string,
): boolean {
  return note.topic?.trim().toLowerCase() === topic.trim().toLowerCase();
}

/** The day a note is about: its lesson's, or the day it was written. */
export function noteDay(
  note: Pick<NoteSummary, 'lessonDate' | 'createdAt'>,
): Date {
  if (note.lessonDate) {
    const [year = 0, month = 1, day = 1] = note.lessonDate
      .split('-')
      .map(Number);
    return new Date(year, month - 1, day);
  }
  const created = new Date(note.createdAt);
  return new Date(created.getFullYear(), created.getMonth(), created.getDate());
}

export interface NoteMonth {
  /** YYYY-MM */
  key: string;
  /** The first day of the month. */
  month: Date;
  notes: NoteSummary[];
}

/** The notes by the month of their day, in the order they came in. */
export function notesByMonth(notes: readonly NoteSummary[]): NoteMonth[] {
  const months = new Map<string, NoteMonth>();
  for (const note of notes) {
    const day = noteDay(note);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}`;
    let month = months.get(key);
    if (!month) {
      month = {
        key,
        month: new Date(day.getFullYear(), day.getMonth(), 1),
        notes: [],
      };
      months.set(key, month);
    }
    month.notes.push(note);
  }
  return [...months.values()];
}

type SubjectPrefill = Pick<
  NotePrefill,
  'subjectId' | 'customSubject' | 'courseId'
>;

/** What a new note starts out with to land where the address leads. */
export function subjectPrefill({
  subjectId,
  subjectName,
  courseId,
}: Pick<
  ShelfAddress,
  'subjectId' | 'subjectName' | 'courseId'
>): SubjectPrefill {
  return subjectId
    ? { subjectId, courseId: courseId ?? undefined }
    : { customSubject: subjectName };
}

/**
 * What a new note for the shelf starts out with: the course on screen, or the
 * member's own where all of them are.
 */
export function shelfPrefill({ shelf, course }: ShelfView): SubjectPrefill {
  const shown = course ?? shelf.courses.find(({ isOwn }) => isOwn);
  return subjectPrefill({ ...shelf, courseId: shown?.id });
}
