import { NOTE_TITLE_MAX_LENGTH } from '@/modules/notes/types';

/** How a line opens an entry of a list. */
const BULLET = /^\s*[-*•]\s+/;

/** Ends after a word, or else at least not within a character. */
function cutToTitle(line: string): string {
  const start = line
    .slice(0, NOTE_TITLE_MAX_LENGTH - 1)
    .replace(/[\uD800-\uDBFF]$/, '');
  const lastSpace = start.lastIndexOf(' ');
  return `${lastSpace > 0 ? start.slice(0, lastSpace) : start}…`;
}

/**
 * A note as it is saved. One written without a title takes the first line of
 * its text, which then leaves the text unless it is needed there: as the start
 * of a list, or in full where it is too long for a title.
 */
export function titledNote(note: { title: string; content: string }): {
  title: string;
  content: string;
} {
  const title = note.title.trim();
  const content = note.content.trim();
  if (title || !content) return { title, content };

  const [firstLine = '', ...rest] = content.split('\n');
  const line = firstLine.replace(BULLET, '').replace(/\s+/g, ' ').trim();
  if (line.length > NOTE_TITLE_MAX_LENGTH)
    return { title: cutToTitle(line), content };
  return {
    title: line,
    content: BULLET.test(firstLine) ? content : rest.join('\n').trim(),
  };
}
