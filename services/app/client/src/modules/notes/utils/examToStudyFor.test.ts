import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import { examToStudyFor } from './examToStudyFor';

const NOW = new Date(2026, 10, 24, 15, 0);

function task(
  id: string,
  dueDate: Date,
  category: Task['category'] = 'exam',
  change: Partial<Task> = {},
): Task {
  return {
    id,
    category,
    type: category === 'exam' ? 'written_exam' : undefined,
    title: id,
    subjectId: 'math-id',
    subjectName: 'math',
    takesCourse: true,
    description: '',
    attachments: [],
    dueDate: dueDate.toISOString(),
    editors: [],
    editorNote: '',
    canGenerateSolution: false,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    private: false,
    revision: 1,
    ...change,
  };
}

const notChecked = () => false;

describe('examToStudyFor', () => {
  it('picks the exam due soonest', () => {
    const found = examToStudyFor(
      [
        task('later', new Date(2026, 10, 28)),
        task('soonest', new Date(2026, 10, 26)),
        task('middle', new Date(2026, 10, 27)),
      ],
      notChecked,
      NOW,
    );
    expect(found?.id).toBe('soonest');
  });

  it('includes today and the seventh day, but not the eighth', () => {
    expect(
      examToStudyFor([task('today', new Date(2026, 10, 24))], notChecked, NOW)
        ?.id,
    ).toBe('today');
    expect(
      examToStudyFor([task('week', new Date(2026, 11, 1))], notChecked, NOW)
        ?.id,
    ).toBe('week');
    expect(
      examToStudyFor([task('far', new Date(2026, 11, 2))], notChecked, NOW),
    ).toBeUndefined();
  });

  it('skips past exams, completed exams and other task types', () => {
    const found = examToStudyFor(
      [
        task('past', new Date(2026, 10, 23)),
        task('checked', new Date(2026, 10, 25)),
        task('assignment', new Date(2026, 10, 25), 'assignment'),
        task('open', new Date(2026, 10, 30)),
      ],
      (id) => id === 'checked',
      NOW,
    );
    expect(found?.id).toBe('open');
  });

  it('skips exams of courses the member does not surely take', () => {
    const found = examToStudyFor(
      [
        task('other_course', new Date(2026, 10, 25), 'exam', {
          takesCourse: false,
        }),
        task('typed_in', new Date(2026, 10, 25), 'exam', { subjectId: null }),
        task('own', new Date(2026, 10, 30)),
      ],
      notChecked,
      NOW,
    );
    expect(found?.id).toBe('own');
  });

  it('includes only written exams and tests', () => {
    const found = examToStudyFor(
      [
        task('untyped', new Date(2026, 10, 25), 'exam', { type: null }),
        task('oral', new Date(2026, 10, 25), 'exam', { type: 'oral_exam' }),
        task('presentation', new Date(2026, 10, 25), 'exam', {
          type: 'presentation',
        }),
        task('practical', new Date(2026, 10, 25), 'exam', {
          type: 'practical_exam',
        }),
        task('test', new Date(2026, 10, 27), 'exam', { type: 'test' }),
        task('written', new Date(2026, 10, 28), 'exam', {
          type: 'written_exam',
        }),
      ],
      notChecked,
      NOW,
    );
    expect(found?.id).toBe('test');
    expect(found?.type).toBe('test');
  });
});
