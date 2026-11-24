/** A `-` or `*` opening a line, before a space: the one bit of markup descriptions support. */
export const BULLET_MARKER = /(?<=^[ \t]*)([-*])(?=[ \t])/gm;

/** Indent, marker and the spacing after it, at the start of a bullet line. */
const BULLET_PREFIX = /^([ \t]*)([-*])([ \t]+)/;
const INDENT = '  ';

export type BulletListKey = 'Enter' | 'Tab' | 'ShiftTab' | 'Backspace';

/** Replace `start`..`end` with `text`, then put the caret at `caret`. */
export interface TextEdit {
  start: number;
  end: number;
  text: string;
  caret: number;
}

interface BulletLine {
  lineStart: number;
  lineEnd: number;
  indent: string;
  marker: string;
  prefixLength: number;
}

function lineStartAt(text: string, index: number): number {
  return text.lastIndexOf('\n', index - 1) + 1;
}

function lineEndAt(text: string, index: number): number {
  const end = text.indexOf('\n', index);
  return end === -1 ? text.length : end;
}

function bulletLineAt(text: string, index: number): BulletLine | null {
  const lineStart = lineStartAt(text, index);
  const lineEnd = lineEndAt(text, index);
  const match = BULLET_PREFIX.exec(text.slice(lineStart, lineEnd));
  const [prefix, indent, marker] = match ?? [];
  if (prefix === undefined || indent === undefined || marker === undefined) {
    return null;
  }
  return { lineStart, lineEnd, indent, marker, prefixLength: prefix.length };
}

function indentWidth(indent: string): number {
  return indent.replace(/\t/g, INDENT).length;
}

/** Enter continues the list; on an empty item it ends the list instead. */
function continueList(
  text: string,
  start: number,
  end: number,
): TextEdit | null {
  const line = bulletLineAt(text, start);
  if (!line || start < line.lineStart + line.prefixLength) return null;
  const itemIsEmpty =
    start === end &&
    text.slice(line.lineStart + line.prefixLength, line.lineEnd).trim() === '';
  if (itemIsEmpty) {
    return {
      start: line.lineStart,
      end: line.lineEnd,
      text: '',
      caret: line.lineStart,
    };
  }
  const continuation = `\n${line.indent}${line.marker} `;
  return { start, end, text: continuation, caret: start + continuation.length };
}

/** An item nests at most one level deeper than the item above it. */
function indentItem(text: string, start: number, end: number): TextEdit | null {
  const line = bulletLineAt(text, start);
  if (!line || end > line.lineEnd || line.lineStart === 0) return null;
  const previous = bulletLineAt(text, line.lineStart - 1);
  if (!previous || indentWidth(line.indent) > indentWidth(previous.indent))
    return null;
  return {
    start: line.lineStart,
    end: line.lineStart,
    text: INDENT,
    caret: start + INDENT.length,
  };
}

function outdentItem(
  text: string,
  start: number,
  end: number,
): TextEdit | null {
  const line = bulletLineAt(text, start);
  if (!line || end > line.lineEnd || line.indent === '') return null;
  const leadingSpaces =
    line.indent.length - line.indent.replace(/^ +/, '').length;
  const removed = leadingSpaces ? Math.min(INDENT.length, leadingSpaces) : 1;
  return {
    start: line.lineStart,
    end: line.lineStart + removed,
    text: '',
    caret: Math.max(line.lineStart, start - removed),
  };
}

/** Backspace right after the marker turns the item back into plain text. */
function removeMarker(
  text: string,
  start: number,
  end: number,
): TextEdit | null {
  if (start !== end) return null;
  const line = bulletLineAt(text, start);
  if (!line || start !== line.lineStart + line.prefixLength) return null;
  const markerStart = line.lineStart + line.indent.length;
  return { start: markerStart, end: start, text: '', caret: markerStart };
}

/**
 * The edit a list key makes at the selection `start`..`end`, or null when the
 * key keeps its usual behaviour (outside a list, Tab still moves the focus).
 */
export function bulletListEdit(
  text: string,
  start: number,
  end: number,
  key: BulletListKey,
): TextEdit | null {
  switch (key) {
    case 'Enter':
      return continueList(text, start, end);
    case 'Tab':
      return indentItem(text, start, end);
    case 'ShiftTab':
      return outdentItem(text, start, end);
    case 'Backspace':
      return removeMarker(text, start, end);
  }
}
