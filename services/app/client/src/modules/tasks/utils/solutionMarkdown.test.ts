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
      {
        type: 'list',
        ordered: true,
        start: 1,
        items: ['First step', 'Second step'],
      },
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

  it('keeps the numbers of a list that calculations interrupt', () => {
    const blocks = parseSolutionMarkdown(
      ['1. Schritt: x eliminieren', '-3y = -9', '2. Schritt: einsetzen'].join(
        '\n',
      ),
    );
    expect(blocks).toEqual([
      {
        type: 'list',
        ordered: true,
        start: 1,
        items: ['Schritt: x eliminieren'],
      },
      { type: 'paragraph', text: '-3y = -9' },
      { type: 'list', ordered: true, start: 2, items: ['Schritt: einsetzen'] },
    ]);
  });

  it('keeps the numbers of exercises that do not follow each other', () => {
    const blocks = parseSolutionMarkdown('3. x = 4\n4. x = 1\n7. x = 2');
    expect(blocks).toEqual([
      { type: 'list', ordered: true, start: 3, items: ['x = 4', 'x = 1'] },
      { type: 'list', ordered: true, start: 7, items: ['x = 2'] },
    ]);
  });

  it('reads items with blank lines between them as one list', () => {
    expect(
      parseSolutionMarkdown('1. Reparationen\n\n2. Inflation\n\nFazit'),
    ).toEqual([
      {
        type: 'list',
        ordered: true,
        start: 1,
        items: ['Reparationen', 'Inflation'],
      },
      { type: 'paragraph', text: 'Fazit' },
    ]);
    expect(parseSolutionMarkdown('- a\n\n- b')).toEqual([
      { type: 'list', ordered: false, items: ['a', 'b'] },
    ]);
  });

  it('keeps code as it is written', () => {
    const code = [
      'if __name__ == "__main__":',
      '    # 1. Zahl',
      '',
      '    print(2 ** 3)',
    ];
    expect(
      parseSolutionMarkdown(
        ['Programm:', '```python', ...code, '```', 'Fertig.'].join('\n'),
      ),
    ).toEqual([
      { type: 'paragraph', text: 'Programm:' },
      { type: 'code', text: code.join('\n') },
      { type: 'paragraph', text: 'Fertig.' },
    ]);
  });

  it('shows code whose end is still on its way', () => {
    expect(parseSolutionMarkdown('```python\nfor i in range(3):')).toEqual([
      { type: 'code', text: 'for i in range(3):' },
    ]);
    expect(parseSolutionMarkdown('```python\n')).toEqual([]);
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
    expect(trimIncompleteMarkdownTail('Programm:\n```pyth')).toBe('Programm:');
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
