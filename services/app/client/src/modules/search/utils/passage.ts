import { normalizeSearchText } from '@/common/utils/searchRank';

/** More than a row shows on one line, which cuts it off where it ends. */
export const PASSAGE_LENGTH = 80;

/** How far before a match the passage starts, so a narrow row shows both. */
const LEAD_LENGTH = 20;

/** Where the query is in the text, or else the first of its words found. */
function matchIn(text: string, query: string): number {
  const phrase = normalizeSearchText(query);
  if (!phrase) return -1;
  return (
    [phrase, ...phrase.split(/\s+/)]
      .map((words) => text.indexOf(words))
      .find((index) => index !== -1) ?? -1
  );
}

/**
 * A line of a longer text: the words around what the query finds in it, or
 * without a match its start.
 */
export function passageAround(text: string, query: string): string {
  // Composed letters, so each stays one character without its accent.
  const line = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  const match = matchIn(normalizeSearchText(line), query);
  if (match <= LEAD_LENGTH) return line.slice(0, PASSAGE_LENGTH);

  const start = line.indexOf(' ', match - LEAD_LENGTH) + 1;
  const from = start > 0 && start <= match ? start : match;
  return `…${line.slice(from, from + PASSAGE_LENGTH)}`;
}
