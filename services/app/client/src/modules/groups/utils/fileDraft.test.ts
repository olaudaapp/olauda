import { describe, expect, it } from 'vitest';
import type { FileDraftDto } from '@/api/schema';
import { draftChoices, noteDraftPrefill, taskDraftPrefill } from './fileDraft';

const exam: FileDraftDto = {
  kind: 'exam',
  type: 'written_exam',
  title: 'Quadratic equations',
  subjectId: 'math',
  courseId: 'advanced',
  dueDate: '2027-01-19',
  dueTime: { kind: 'period', slot: 2 },
  lengthMins: 90,
  turnedFiles: [],
};

describe('reviewing uploaded files', () => {
  it('only offers forms the member can create', () => {
    expect(draftChoices([])).toEqual([]);
    expect(draftChoices(['create_notes'])).toEqual(['note']);
    expect(draftChoices(['create_items'])).toEqual(['assignment', 'exam']);
    expect(draftChoices(['create_notes', 'create_items'])).toEqual([
      'assignment',
      'exam',
      'note',
    ]);
  });

  it('uses the exam timing and keeps the description empty', () => {
    const prefill = taskDraftPrefill('exam', exam, { dueDate: '2026-12-20' });
    expect(prefill).toMatchObject({
      title: exam.title,
      type: 'written_exam',
      dueDate: exam.dueDate,
      dueTime: exam.dueTime,
      lengthMins: 90,
      courseId: 'advanced',
    });
    expect(prefill).not.toHaveProperty('description');
  });

  it('keeps the subject but drops exam details when corrected to an assignment', () => {
    const prefill = taskDraftPrefill('assignment', exam);
    expect(prefill.subjectId).toBe('math');
    expect(prefill.type).toBeUndefined();
    expect(prefill.dueDate).toBeUndefined();
    expect(prefill.dueTime).toBeUndefined();
    expect(prefill.lengthMins).toBeUndefined();
  });

  it('does not carry a lesson from another course into a corrected note', () => {
    const prefill = noteDraftPrefill(exam, {
      subjectId: 'math',
      courseId: 'basic',
      topic: 'Ratios',
      lesson: { lessonId: 'lesson', date: '2026-12-19' },
    });
    expect(prefill.courseId).toBe('advanced');
    expect(prefill.lesson).toBeUndefined();
    expect(prefill.guessLesson).toBe(true);
    expect(prefill.topic).toBeUndefined();
    expect(prefill).not.toHaveProperty('content');
  });

  it('keeps a matching lesson and reuses a suggested topic', () => {
    const lesson = { lessonId: 'lesson', date: '2026-12-19' };
    const note: FileDraftDto = {
      kind: 'note',
      title: 'Polynomials',
      topic: 'Algebra',
      turnedFiles: [],
    };
    expect(noteDraftPrefill(note, { lesson, subjectId: 'math' })).toMatchObject(
      {
        lesson,
        guessLesson: false,
        topic: 'Algebra',
        subjectId: 'math',
      },
    );
  });

  it('falls back to the page context when reading the files fails', () => {
    expect(
      taskDraftPrefill('assignment', undefined, {
        subjectId: 'art',
        type: 'project',
      }),
    ).toMatchObject({ subjectId: 'art', type: 'project' });
    expect(noteDraftPrefill(undefined, { topic: 'Color' }).topic).toBe('Color');
  });
});
