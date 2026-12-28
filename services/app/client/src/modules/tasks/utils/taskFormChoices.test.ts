import { describe, expect, it } from 'vitest';
import { hasUnsavedChoice, type TaskFormChoices } from './taskFormChoices';

const none: TaskFormChoices = { type: null, subject: '', course: '' };
const latin: TaskFormChoices = {
  type: 'homework',
  subject: 'latin',
  course: 'latin-1',
};

const editing = { isNew: false, ownCourse: 'latin-2' };
const creating = { isNew: true, ownCourse: 'latin-2' };

describe('hasUnsavedChoice', () => {
  it('finds nothing to lose in an untouched form', () => {
    expect(hasUnsavedChoice(latin, latin, editing)).toBe(false);
    expect(hasUnsavedChoice(none, none, creating)).toBe(false);
  });

  it('counts another type, subject or course of an existing task', () => {
    for (const change of [
      { type: 'dalton' as const },
      { type: null },
      { subject: 'french', course: '' },
      { course: 'latin-2' },
      { course: '' },
    ]) {
      expect(hasUnsavedChoice({ ...latin, ...change }, latin, editing)).toBe(
        true,
      );
    }
  });

  it('leaves out the own course the form fills in by itself', () => {
    const opened = { ...latin, course: '' };
    expect(
      hasUnsavedChoice({ ...latin, course: 'latin-2' }, opened, editing),
    ).toBe(false);
    expect(
      hasUnsavedChoice({ ...latin, course: 'latin-1' }, opened, editing),
    ).toBe(true);
  });

  it('counts what a new task was given, not what it had taken back', () => {
    expect(hasUnsavedChoice({ ...none, subject: 'art' }, none, creating)).toBe(
      true,
    );
    expect(hasUnsavedChoice(none, latin, creating)).toBe(false);
  });
});
