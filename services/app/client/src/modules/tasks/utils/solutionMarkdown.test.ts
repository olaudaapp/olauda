import { describe, expect, it } from 'vitest';
import {
  parseSolutionMarkdown,
  tokenizeRevealText,
  trimIncompleteMarkdownTail,
} from './solutionMarkdown';

describe('parseSolutionMarkdown', () => {
  it('parses plain paragraphs and preserves line breaks inside one paragraph', () => {
    const blocks = parseSolutionMarkdown(
      '2x + 5 = 17\n2x = 12\nx = 6\n\nAnswer is 6.',
    );
    expect(blocks).toEqual([
      { type: 'paragraph', text: '2x + 5 = 17\n2x = 12\nx = 6' },
      { type: 'paragraph', text: 'Answer is 6.' },
    ]);
  });

  it('parses h3 headings, unordered lists, and ordered lists', () => {
    const blocks = parseSolutionMarkdown(
      [
        '### Aufgabe 8',
        '1. First step',
        '2. Second step',
        '',
        '### Wichtige Jahre',
        '- 1871: Reichsgründung',
        '- 1989: Mauerfall',
      ].join('\n'),
    );

    expect(blocks).toEqual([
      { type: 'heading', text: 'Aufgabe 8' },
      { type: 'list', ordered: true, items: ['First step', 'Second step'] },
      { type: 'heading', text: 'Wichtige Jahre' },
      {
        type: 'list',
        ordered: false,
        items: ['1871: Reichsgründung', '1989: Mauerfall'],
      },
    ]);
  });

  it('parses pipe tables and normalizes short rows', () => {
    const blocks = parseSolutionMarkdown(
      [
        '### Vergleich',
        '| Jahr | Ereignis |',
        '| --- | --- |',
        '| 1949 | Gründung der BRD |',
        '| 1990 |',
      ].join('\n'),
    );

    expect(blocks).toEqual([
      { type: 'heading', text: 'Vergleich' },
      {
        type: 'table',
        headers: ['Jahr', 'Ereignis'],
        rows: [
          ['1949', 'Gründung der BRD'],
          ['1990', ''],
        ],
      },
    ]);
  });

  it('strips accidental bold markers while keeping single-asterisk math intact', () => {
    const blocks = parseSolutionMarkdown('**Result:** 2 * 3 * x = 6x');
    expect(blocks).toEqual([
      { type: 'paragraph', text: 'Result: 2 * 3 * x = 6x' },
    ]);
  });
});

describe('trimIncompleteMarkdownTail', () => {
  it('hides incomplete heading, list, and table separator markers at the tail', () => {
    expect(trimIncompleteMarkdownTail('### ')).toBe('');
    expect(trimIncompleteMarkdownTail('First line\n- ')).toBe('First line');
    expect(trimIncompleteMarkdownTail('First line\n1. ')).toBe('First line');
    expect(trimIncompleteMarkdownTail('| A | B |\n| --- |')).toBe('| A | B |');
  });

  it('preserves real text and standalone numeric answers', () => {
    expect(trimIncompleteMarkdownTail('### Aufgabe 1')).toBe('### Aufgabe 1');
    expect(trimIncompleteMarkdownTail('Ergebnis:\n42')).toBe('Ergebnis:\n42');
    expect(trimIncompleteMarkdownTail('- First item')).toBe('- First item');
  });
});

describe('tokenizeRevealText', () => {
  it('splits words and preserves whitespace and newlines verbatim', () => {
    expect(tokenizeRevealText('2x + 5\nx = 6')).toEqual([
      { text: '2x', whitespace: false, inline: false },
      { text: ' ', whitespace: true, inline: true },
      { text: '+', whitespace: false, inline: false },
      { text: ' ', whitespace: true, inline: true },
      { text: '5', whitespace: false, inline: false },
      { text: '\n', whitespace: true, inline: true },
      { text: 'x', whitespace: false, inline: false },
      { text: ' ', whitespace: true, inline: true },
      { text: '=', whitespace: false, inline: false },
      { text: ' ', whitespace: true, inline: true },
      { text: '6', whitespace: false, inline: false },
    ]);
  });

  it('marks very long tokens as inline so wrapping is never broken', () => {
    const longToken = 'https://example.com/very/long/path/to/resource';
    expect(tokenizeRevealText(longToken)).toEqual([
      { text: longToken, whitespace: false, inline: true },
    ]);
  });
});
