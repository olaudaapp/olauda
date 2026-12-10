import type { Task } from '@/modules/tasks/types';

/** Far enough ahead to start studying, near enough to be pressing. */
export const STUDY_WINDOW_DAYS = 7;

/** Exam types that call for studying from class notes. */
export type StudyExamType = 'written_exam' | 'test';
export type StudyExam = Task & { type: StudyExamType };

function isStudyExamType(type: Task['type']): type is StudyExamType {
  return type === 'written_exam' || type === 'test';
}

/**
 * Whether the member surely takes the exam's subject. A subject typed in by
 * hand counts as everybody's elsewhere, but nobody chose it, so it is left out.
 */
function isSurelyTaken(task: Task): boolean {
  return task.takesCourse && !!task.subjectId;
}

/**
 * The open written exam or test due soonest from today through the next
 * `STUDY_WINDOW_DAYS` days, of a subject the member surely takes, which the
 * library suggests studying for.
 */
export function examToStudyFor(
  tasks: readonly Task[],
  isChecked: (taskId: string) => boolean,
  now: Date = new Date(),
): StudyExam | undefined {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(today);
  end.setDate(end.getDate() + STUDY_WINDOW_DAYS + 1);

  let soonest: { task: StudyExam; due: number } | undefined;
  for (const task of tasks) {
    if (
      task.category !== 'exam' ||
      !isStudyExamType(task.type) ||
      !isSurelyTaken(task) ||
      isChecked(task.id)
    ) {
      continue;
    }
    const due = new Date(task.dueDate).getTime();
    if (due < today.getTime() || due >= end.getTime()) continue;
    const studyExam: StudyExam = { ...task, type: task.type };
    if (!soonest || due < soonest.due) soonest = { task: studyExam, due };
  }
  return soonest?.task;
}
