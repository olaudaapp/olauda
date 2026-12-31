import { describe, expect, it } from 'vitest';
import { NOTE_TITLE_MAX_LENGTH } from '@/modules/notes/types';
import { titledNote } from './noteTitle';

describe('titledNote', () => {
  it('leaves a note with a title as it is written', () => {
    expect(
      titledNote({ title: ' Slope ', content: ' y = mx + b\nm is the slope ' }),
    ).toEqual({ title: 'Slope', content: 'y = mx + b\nm is the slope' });
  });

  it('makes the first line the title and keeps the rest', () => {
    expect(
      titledNote({ title: '', content: 'Theater trip\n\nWe saw\tHamlet.' }),
    ).toEqual({ title: 'Theater trip', content: 'We saw\tHamlet.' });
    expect(titledNote({ title: ' ', content: 'Book\tp. 12' })).toEqual({
      title: 'Book p. 12',
      content: '',
    });
  });

  it('keeps a line in the text that is too long for a title', () => {
    const content = `${'word '.repeat(30).trim()}\nMore`;
    const titled = titledNote({ title: '', content });

    expect(titled.content).toBe(content);
    expect(titled.title).toMatch(/^word( word)+…$/);
    expect(titled.title.length).toBeLessThanOrEqual(NOTE_TITLE_MAX_LENGTH);
  });

  it('cuts a line without spaces, and no character in half', () => {
    const { title } = titledNote({ title: '', content: '🎭'.repeat(90) });

    expect(title).toMatch(/^🎭+…$/u);
    expect(title.length).toBeLessThanOrEqual(NOTE_TITLE_MAX_LENGTH);
  });

  it('leaves a list whole that starts right away', () => {
    expect(titledNote({ title: '', content: '- Light\n- Water' })).toEqual({
      title: 'Light',
      content: '- Light\n- Water',
    });
  });

  it('has no title where nothing is written', () => {
    expect(titledNote({ title: ' ', content: ' \n ' })).toEqual({
      title: '',
      content: '',
    });
  });
});
