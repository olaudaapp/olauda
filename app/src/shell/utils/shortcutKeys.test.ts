import { describe, expect, it } from 'vitest';
import { isAltLetter } from './shortcutKeys';

const keystroke = (
  stroke: Partial<Parameters<typeof isAltLetter>[0]>,
): Parameters<typeof isAltLetter>[0] => ({
  key: '',
  code: '',
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  ...stroke,
});

describe('isAltLetter', () => {
  it('matches the typed letter with Alt', () => {
    expect(isAltLetter(keystroke({ key: 'p', code: 'KeyP' }), 'p')).toBe(true);
    expect(isAltLetter(keystroke({ key: 'P', code: 'KeyP' }), 'p')).toBe(true);
  });

  it('matches the physical key when Option types another character', () => {
    expect(isAltLetter(keystroke({ key: 'π', code: 'KeyP' }), 'p')).toBe(true);
    expect(isAltLetter(keystroke({ key: 'Dead', code: 'KeyN' }), 'n')).toBe(
      true,
    );
  });

  it('follows the typed letter, not the key position, in other layouts', () => {
    expect(isAltLetter(keystroke({ key: 'q', code: 'KeyA' }), 'a')).toBe(false);
    expect(isAltLetter(keystroke({ key: 'a', code: 'KeyQ' }), 'a')).toBe(true);
  });

  it('needs Alt alone', () => {
    expect(isAltLetter(keystroke({ key: 'p', altKey: false }), 'p')).toBe(
      false,
    );
    expect(isAltLetter(keystroke({ key: 'p', ctrlKey: true }), 'p')).toBe(
      false,
    );
    expect(isAltLetter(keystroke({ key: 'p', metaKey: true }), 'p')).toBe(
      false,
    );
  });
});
