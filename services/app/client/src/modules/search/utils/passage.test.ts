import { describe, expect, it } from 'vitest';
import { PASSAGE_LENGTH, passageAround } from './passage';

const TEXT =
  'Photosynthesis takes place in the chloroplasts.\n\n- It needs light and water\n- The Calvin cycle then builds glucose from carbon dioxide.';

describe('passageAround', () => {
  it('starts at the beginning without a match, on one line', () => {
    for (const query of ['', '  ', 'mitosis']) {
      expect(passageAround(TEXT, query)).toBe(
        'Photosynthesis takes place in the chloroplasts. - It needs light and water - The',
      );
    }
  });

  it('starts at the beginning for a match close to it', () => {
    expect(passageAround(TEXT, 'takes')).toMatch(/^Photosynthesis takes/);
  });

  it('shows the words around a match further on', () => {
    expect(passageAround(TEXT, 'calvin')).toBe(
      '…and water - The Calvin cycle then builds glucose from carbon dioxide.',
    );
  });

  it('prefers the whole query to one of its words', () => {
    expect(passageAround(TEXT, 'light and water')).toContain('light and water');
    expect(passageAround(TEXT, 'glucose photosynthesis')).toContain('glucose');
  });

  it('finds words without their accents and keeps those in the text', () => {
    const text = `${'Wort '.repeat(10)}Ökologie der Wälder`;
    expect(passageAround(text, 'walder')).toBe('…Wort Ökologie der Wälder');
    expect(passageAround(text.normalize('NFD'), 'wälder')).toBe(
      '…Wort Ökologie der Wälder',
    );
  });

  it('starts at the match within a long word', () => {
    const text = `${'x'.repeat(60)}needle and more`;
    expect(passageAround(text, 'needle')).toBe('…needle and more');
  });

  it('stays as short as a line', () => {
    const text = `${'before '.repeat(50)}needle${' after'.repeat(50)}`;
    for (const query of ['', 'needle']) {
      expect(passageAround(text, query).length).toBeLessThanOrEqual(
        PASSAGE_LENGTH + 1,
      );
    }
  });
});
