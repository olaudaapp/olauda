import { describe, expect, it } from 'vitest';
import { hasUnsavedNoteChoice, type NoteFormChoices } from './noteFormChoices';

const filledIn: NoteFormChoices = {
  subject: 'latin',
  course: '',
  lesson: 'monday',
};

const creating = { isNew: true, ownCourse: 'latin-2' };
const editing = { isNew: false, ownCourse: 'latin-2' };

describe('hasUnsavedNoteChoice', () => {
  it('finds nothing to lose in what the form filled in by itself', () => {
    expect(hasUnsavedNoteChoice(filledIn, filledIn, creating)).toBe(false);
    expect(
      hasUnsavedNoteChoice(
        { ...filledIn, course: 'latin-2' },
        filledIn,
        creating,
      ),
    ).toBe(false);
  });

  it('counts a picked subject, course or lesson', () => {
    for (const change of [
      { subject: 'art', course: '' },
      { course: 'latin-1' },
      { lesson: 'tuesday' },
    ]) {
      expect(
        hasUnsavedNoteChoice({ ...filledIn, ...change }, filledIn, creating),
      ).toBe(true);
    }
  });

  it('counts a cleared lesson only for a note that had it', () => {
    const cleared = { ...filledIn, lesson: '' };

    expect(hasUnsavedNoteChoice(cleared, filledIn, editing)).toBe(true);
    expect(hasUnsavedNoteChoice(cleared, filledIn, creating)).toBe(false);
  });
});
