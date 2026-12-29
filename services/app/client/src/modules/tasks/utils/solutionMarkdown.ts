/**
 * Parses the limited Markdown subset generated for assignment solutions into
 * typed blocks rendered safely via Vue templates (no raw HTML):
 * - level-3 headings (`### Heading`)
 * - unordered (`- `, `* `) and ordered (`1. `, `1) `) lists
 * - pipe tables (rendered inside `BaseTableWrapper`)
 * - fenced code blocks
 * - plain paragraphs
 */
export type SolutionBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: false; items: string[] }
  | { type: 'list'; ordered: true; start: number; items: string[] }
  | { type: 'code'; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

export interface RevealToken {
  text: string;
  whitespace: boolean;
  /** Very long words stay inline so `overflow-wrap: anywhere` can still break them. */
  inline: boolean;
}

const HEADING_RE = /^#{1,6}\s+(.+?)\s*#*$/;
const UNORDERED_ITEM_RE = /^\s*[-*•]\s+(.+)$/;
const ORDERED_ITEM_RE = /^\s*(\d+)[.)]\s+(.+)$/;
const CODE_FENCE_RE = /^\s*```/;
const TABLE_SEPARATOR_CELL_RE = /^:?-{2,}:?$/;
const INCOMPLETE_MARKER_LINE_RE =
  /^\s*(?:#{1,6}|[-*•]|\d+[.)]|`{1,3}[\w+#-]*|\|(?:\s*:?-{1,}:?\s*\|?)*)\s*$/;
const MAX_INLINE_BLOCK_WORD_LENGTH = 28;

/**
 * Hides a trailing line that only holds an unfinished Markdown marker while
 * text is still streaming, so raw `###` or `-` prefixes never flash as plain
 * paragraphs before the next word turns them into headings or lists.
 */
export function trimIncompleteMarkdownTail(input: string): string {
  const lastNewline = input.lastIndexOf('\n');
  const tail = lastNewline === -1 ? input : input.slice(lastNewline + 1);
  if (!tail.trim() || !INCOMPLETE_MARKER_LINE_RE.test(tail)) return input;
  return lastNewline === -1 ? '' : input.slice(0, lastNewline);
}

/**
 * Splits text into word tokens and verbatim whitespace runs so each arriving
 * word can animate in while spaces and newlines keep native wrapping and
 * copy-paste fidelity.
 */
export function tokenizeRevealText(text: string): RevealToken[] {
  const parts = text.match(/\S+|\s+/g);
  if (!parts) return [];
  return parts.map((part) => {
    const whitespace = /^\s+$/.test(part);
    return {
      text: part,
      whitespace,
      inline: whitespace || part.length > MAX_INLINE_BLOCK_WORD_LENGTH,
    };
  });
}

/** Strips accidental bold markers without touching single-asterisk math. */
function cleanInline(text: string): string {
  return text
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
    .replace(/__([^_\n]+?)__/g, '$1')
    .trim();
}

function splitTableRow(line: string, minCols = 2): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return null;

  let inner = trimmed;
  if (inner.startsWith('|')) inner = inner.slice(1);
  if (inner.endsWith('|')) inner = inner.slice(0, -1);

  const cells = inner.split('|').map((cell) => cleanInline(cell));
  return cells.length >= minCols ? cells : null;
}

function isTableSeparator(line: string, expectedCols: number): boolean {
  const cells = splitTableRow(line);
  if (!cells || cells.length !== expectedCols) return false;
  return cells.every((cell) => TABLE_SEPARATOR_CELL_RE.test(cell));
}

function normalizeRow(cells: string[], colCount: number): string[] {
  if (cells.length === colCount) return cells;
  if (cells.length > colCount) return cells.slice(0, colCount);
  return [...cells, ...Array<string>(colCount - cells.length).fill('')];
}

/** Where the next line with text is, from `index` on. */
function skipBlankLines(lines: string[], index: number): number {
  let next = index;
  while (next < lines.length && !lines[next]?.trim()) next++;
  return next;
}

export function parseSolutionMarkdown(input: string): SolutionBlock[] {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const blocks: SolutionBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Code keeps its indentation and anything that looks like Markdown in it
    if (CODE_FENCE_RE.test(line)) {
      const start = ++i;
      while (i < lines.length && !CODE_FENCE_RE.test(lines[i] ?? '')) i++;
      const text = lines.slice(start, i).join('\n').trimEnd();
      if (text) blocks.push({ type: 'code', text });
      i++;
      continue;
    }

    // Heading (### ...)
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch?.[1]) {
      blocks.push({ type: 'heading', text: cleanInline(headingMatch[1]) });
      i++;
      continue;
    }

    // Pipe table (header + separator + optional body rows)
    const headerCells = splitTableRow(line);
    const nextLine = lines[i + 1];
    if (
      headerCells &&
      nextLine !== undefined &&
      isTableSeparator(nextLine, headerCells.length)
    ) {
      const colCount = headerCells.length;
      const rows: string[][] = [];
      i += 2;

      while (i < lines.length) {
        const rowLine = lines[i] ?? '';
        if (!rowLine.trim()) break;
        const rowCells = splitTableRow(rowLine, 1);
        if (!rowCells) break;
        rows.push(normalizeRow(rowCells, colCount));
        i++;
      }

      blocks.push({ type: 'table', headers: headerCells, rows });
      continue;
    }

    // Unordered list
    const unorderedMatch = UNORDERED_ITEM_RE.exec(line);
    if (unorderedMatch?.[1]) {
      const items: string[] = [];
      let next = i;
      while (next < lines.length) {
        const itemMatch = UNORDERED_ITEM_RE.exec(lines[next] ?? '');
        if (!itemMatch?.[1]) break;
        items.push(cleanInline(itemMatch[1]));
        i = next + 1;
        next = skipBlankLines(lines, i);
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list. Its numbers can be those of the exercises (3, 5, 8) or go
    // on after a calculation, so another number than the next starts a new one.
    const orderedMatch = ORDERED_ITEM_RE.exec(line);
    if (orderedMatch) {
      const start = Number(orderedMatch[1]);
      const items: string[] = [];
      let next = i;
      while (next < lines.length) {
        const itemMatch = ORDERED_ITEM_RE.exec(lines[next] ?? '');
        if (!itemMatch?.[2]) break;
        const number = Number(itemMatch[1]);
        if (number !== start + items.length && number !== start) break;
        items.push(cleanInline(itemMatch[2]));
        i = next + 1;
        next = skipBlankLines(lines, i);
      }
      blocks.push({ type: 'list', ordered: true, start, items });
      continue;
    }

    // Plain paragraph (collect consecutive non-block lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] ?? '';
      const curTrimmed = cur.trim();
      if (!curTrimmed) break;
      if (
        CODE_FENCE_RE.test(cur) ||
        HEADING_RE.test(curTrimmed) ||
        UNORDERED_ITEM_RE.test(cur) ||
        ORDERED_ITEM_RE.test(cur)
      ) {
        break;
      }
      const maybeHeader = splitTableRow(cur);
      const lookahead = lines[i + 1];
      if (
        maybeHeader &&
        lookahead !== undefined &&
        isTableSeparator(lookahead, maybeHeader.length)
      ) {
        break;
      }
      paraLines.push(cleanInline(cur));
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
    }
  }

  return blocks;
}
