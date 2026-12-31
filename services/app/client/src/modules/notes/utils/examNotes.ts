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
>;

/** The first and last day of an exam, which can be taken in turns. */
export function examDays(
  { dueDate, individualDates }: Pick<Task, 'dueDate' | 'individualDates'>,
  timeZone: string,
): { first: string; last: string } {
  const first = schoolDayOf(new Date(dueDate), timeZone);
  return { first, last: individualDates?.latestDate ?? first };
}

function isOfSameCourse(earlier: Exam, exam: Exam): boolean {
  if (!earlier.subjectId || !exam.subjectId) {
    return (
      !earlier.subjectId &&
      !exam.subjectId &&
      earlier.subjectName.toLowerCase() === exam.subjectName.toLowerCase()
    );
  }
  if (earlier.subjectId !== exam.subjectId) return false;
  if (!earlier.courseId || earlier.courseId === exam.courseId) return true;
  return !exam.courseId && earlier.takesCourse;
}

/**
 * Whether what was covered before the earlier exam is done with. A written exam
 * closes what came before it, any other only for the next one of its kind: a
 * vocabulary test says nothing about what a written exam asks. One without a
 * type could be either, so it closes nothing and rather too many notes show.
 */
const closesWhatCameBefore = (earlier: Exam, exam: Exam): boolean =>
  earlier.type === 'written_exam' ||
  (!!earlier.type && earlier.type === exam.type);

/**
 * The last day of the course's latest exam before this one, from which on
 * notes are about this one, as YYYY-MM-DD. Undefined where none is known.
 */
export function dayOfExamBefore(
  exam: Exam,
  exams: readonly Exam[],
  timeZone: string,
): string | undefined {
  const { first } = examDays(exam, timeZone);
  return exams
    .filter(
      (earlier) =>
        isOfSameCourse(earlier, exam) && closesWhatCameBefore(earlier, exam),
    )
    .map((earlier) => examDays(earlier, timeZone).last)
    .filter((day) => day < first)
    .sort()
    .at(-1);
}

/**
 * The notes from one YYYY-MM-DD day through another, both included; without a
 * first day, all of them up to the last.
 */
export function notesBetween<
  T extends Pick<NoteSummary, 'lessonDate' | 'createdAt'>,
>(notes: readonly T[], from: string | undefined, to: string): T[] {
  return notes.filter((note) => {
    const day = isoDate(noteDay(note));
    return (!from || from <= day) && day <= to;
  });
}
