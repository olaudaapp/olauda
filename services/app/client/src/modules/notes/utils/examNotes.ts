import { isoDate } from '@/common/utils/isoDate';
import type { NoteSummary } from '@/modules/notes/types';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { noteDay } from './shelves';

type Exam = Pick<
  Task,
  | 'type'
  | 'subjectId'
  | 'subjectName'
  | 'courseId'
  | 'takesCourse'
  | 'dueDate'
  | 'individualDates'
  | 'private'
>;

type DatedNote = Pick<NoteSummary, 'lessonDate' | 'createdAt'>;

/** The first and last day of an exam, which can be taken in turns. */
export function examDays(
  { dueDate, individualDates }: Pick<Task, 'dueDate' | 'individualDates'>,
  timeZone: string,
): { first: string; last: string } {
  const first = schoolDayOf(new Date(dueDate), timeZone);
  return { first, last: individualDates?.latestDate ?? first };
}

/**
 * The exams a course has, with those for its whole subject. Where no course is
 * given, those of the subject and of the courses the member takes in it.
 */
export function examsOfCourse<E extends Exam>(
  exams: readonly E[],
  course: Pick<Exam, 'subjectId' | 'subjectName' | 'courseId'>,
): E[] {
  const name = course.subjectName.trim().toLowerCase();
  return exams.filter((exam) => {
    if (!exam.subjectId || !course.subjectId) {
      return (
        !exam.subjectId &&
        !course.subjectId &&
        exam.subjectName.trim().toLowerCase() === name
      );
    }
    if (exam.subjectId !== course.subjectId) return false;
    if (!exam.courseId || exam.courseId === course.courseId) return true;
    return !course.courseId && exam.takesCourse;
  });
}

/**
 * Whether what was covered before the earlier exam is done with. A written exam
 * closes what came before it, any other only for the next one of its kind: a
 * vocabulary test says nothing about what a written exam asks. One without a
 * type could be either, so it closes nothing and rather too many notes show. The
 * member's private one closes nothing for the group: they may just make one up.
 */
const closesWhatCameBefore = (earlier: Exam, exam: Exam): boolean =>
  !earlier.private &&
  (earlier.type === 'written_exam' ||
    (!!earlier.type && earlier.type === exam.type));

/**
 * The latest exam before this one, where one is known. From its last day on,
 * notes are about this one. `exams` are those of its course.
 */
function examBefore<E extends Exam>(
  exam: Exam,
  exams: readonly E[],
  timeZone: string,
): E | undefined {
  const lastDay = (earlier: Exam) => examDays(earlier, timeZone).last;
  const { first } = examDays(exam, timeZone);
  return exams
    .filter(
      (earlier) =>
        closesWhatCameBefore(earlier, exam) && lastDay(earlier) < first,
    )
    .toSorted((a, b) => lastDay(a).localeCompare(lastDay(b)))
    .at(-1);
}

/** The last day of the exam before this one, as YYYY-MM-DD. */
export function dayOfExamBefore(
  exam: Exam,
  exams: readonly Exam[],
  timeZone: string,
): string | undefined {
  const before = examBefore(exam, exams, timeZone);
  return before && examDays(before, timeZone).last;
}

/**
 * The notes from one YYYY-MM-DD day through another, both included; without
 * one of them, all notes on that side.
 */
export function notesBetween<N extends DatedNote>(
  notes: readonly N[],
  from: string | undefined,
  to: string | undefined,
): N[] {
  return notes.filter((note) => {
    const day = isoDate(noteDay(note));
    return (!from || from <= day) && (!to || day <= to);
  });
}

/** The exams that a course's notes can be narrowed to. */
export type NearExam = 'next' | 'last';

/**
 * A course's notes for its next exam, which are those since the last one, also
 * while nobody has added the next one yet; and the notes for that last one.
 *
 * Empty where that narrows nothing. Without notes, the last exam is left out,
 * the next one is not, as its notes are still to come. `today` is a YYYY-MM-DD
 * day.
 */
export function notesByExam<N extends DatedNote>(
  notes: readonly N[],
  exams: readonly Exam[],
  timeZone: string,
  today: string,
): Partial<Record<NearExam, N[]>> {
  const daysOf = (exam: Exam) => examDays(exam, timeZone);
  const inOrder = exams
    // Nobody studies notes for one.
    .filter(({ type }) => type !== 'presentation')
    .toSorted((a, b) => daysOf(a).first.localeCompare(daysOf(b).first));
  const over = inOrder.filter(
    (exam) => daysOf(exam).last < today && !exam.private,
  );
  const next = inOrder.find((exam) => daysOf(exam).last >= today);
  const last = next
    ? examBefore(next, over, timeZone)
    : (over.findLast(({ type }) => type === 'written_exam') ?? over.at(-1));

  const forNext = notesBetween(
    notes,
    last && daysOf(last).last,
    next && daysOf(next).last,
  );
  if (forNext.length === notes.length) return {};
  const forLast = last
    ? notesBetween(
        notes,
        dayOfExamBefore(last, over, timeZone),
        daysOf(last).last,
      )
    : [];
  return { next: forNext, ...(forLast.length > 0 && { last: forLast }) };
}
