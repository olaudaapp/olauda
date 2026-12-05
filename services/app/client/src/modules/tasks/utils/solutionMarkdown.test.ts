import { describe, expect, it } from 'vitest';
import { parseSolutionMarkdown } from './solutionMarkdown';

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
