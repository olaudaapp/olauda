import { expect, it } from 'vitest';
import { draftChoices } from './fileDraft';

it('only offers destinations the member may create', () => {
  expect(draftChoices([])).toEqual([]);
  expect(draftChoices(['create_items'])).toEqual(['assignment', 'exam']);
  expect(draftChoices(['create_notes'])).toEqual(['note']);
  expect(draftChoices(['create_items', 'create_notes'])).toEqual([
    'assignment',
    'exam',
    'note',
  ]);
});
