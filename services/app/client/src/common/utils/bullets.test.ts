import { describe, expect, it } from 'vitest';
import { bulletListEdit, type BulletListKey, type TextEdit } from './bullets';

/** Applies the key at the `|` in `text` (or the `[`..`]` selection) and returns the result with the caret as `|`. */
function press(textWithCaret: string, key: BulletListKey): string | null {
  const selection = /\[(.*)\]/s.exec(textWithCaret);
  const text = selection
    ? textWithCaret.replace(/[[\]]/g, '')
    : textWithCaret.replace('|', '');
  const start = selection ? selection.index : textWithCaret.indexOf('|');
  const end = selection ? start + (selection[1] ?? '').length : start;
  const edit: TextEdit | null = bulletListEdit(text, start, end, key);
  if (!edit) return null;
  const result = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  return `${result.slice(0, edit.caret)}|${result.slice(edit.caret)}`;
}

describe('bulletListEdit', () => {
  describe('Enter', () => {
    it('continues the list with the same marker and indent', () => {
      expect(press('- milk|', 'Enter')).toBe('- milk\n- |');
      expect(press('  * eggs|', 'Enter')).toBe('  * eggs\n  * |');
    });

    it('splits an item in the middle', () => {
      expect(press('- milk| eggs', 'Enter')).toBe('- milk\n- | eggs');
    });

    it('replaces the selection', () => {
      expect(press('- mi[lk]', 'Enter')).toBe('- mi\n- |');
    });

    it('ends the list on an empty item', () => {
      expect(press('- milk\n- |', 'Enter')).toBe('- milk\n|');
      expect(press('- milk\n  -   |', 'Enter')).toBe('- milk\n|');
    });

    it('leaves plain lines and the caret inside the marker alone', () => {
      expect(press('milk|', 'Enter')).toBeNull();
      expect(press('-milk|', 'Enter')).toBeNull();
      expect(press('|- milk', 'Enter')).toBeNull();
    });
  });

  describe('Tab', () => {
    it('nests an item one level below the item above', () => {
      expect(press('- milk\n- eg|gs', 'Tab')).toBe('- milk\n  - eg|gs');
    });

    it('nests no deeper than one level past the item above', () => {
      expect(press('- milk\n  - eg|gs', 'Tab')).toBeNull();
    });

    it('keeps moving the focus on the first item and on plain lines', () => {
      expect(press('- milk|', 'Tab')).toBeNull();
      expect(press('milk\n- eggs|', 'Tab')).toBeNull();
      expect(press('- milk\neggs|', 'Tab')).toBeNull();
    });

    it('keeps moving the focus when the selection spans lines', () => {
      expect(press('- milk\n- [eggs\n- bread]', 'Tab')).toBeNull();
    });
  });

  describe('Shift+Tab', () => {
    it('lifts a nested item one level', () => {
      expect(press('- milk\n    - eg|gs', 'ShiftTab')).toBe(
        '- milk\n  - eg|gs',
      );
      expect(press('- milk\n\t- eg|gs', 'ShiftTab')).toBe('- milk\n- eg|gs');
      expect(press('- milk\n - eg|gs', 'ShiftTab')).toBe('- milk\n- eg|gs');
    });

    it('keeps moving the focus on a top-level item', () => {
      expect(press('- milk|', 'ShiftTab')).toBeNull();
    });
  });

  describe('Backspace', () => {
    it('turns the item back into plain text right after the marker', () => {
      expect(press('- |milk', 'Backspace')).toBe('|milk');
      expect(press('a\n  - |milk', 'Backspace')).toBe('a\n  |milk');
    });

    it('deletes as usual anywhere else', () => {
      expect(press('- m|ilk', 'Backspace')).toBeNull();
      expect(press('- [m]ilk', 'Backspace')).toBeNull();
      expect(press('-| milk', 'Backspace')).toBeNull();
    });
  });
});
