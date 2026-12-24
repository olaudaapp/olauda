import type { HelpArticleId } from './help';
import type { HelpBlock } from './helpContent';
import { plainHelpText } from './helpText.ts';

/** What the search can find: an article, or one of its sections. */
export interface HelpSearchEntry {
  article: HelpArticleId;
  section?: string;
  title: string;
  /** The article a section belongs to. */
  parent?: string;
  /** Other words people look for it with. */
  keywords?: string;
  text: string;
}

const TITLE = 8;
const KEYWORDS = 6;
const TEXT = 2;
const PARENT = 1;
/** For a word found inside another one, such as the second half of a German compound. */
const INSIDE_WORD = 0.4;
/** Results scoring below this share of the best one only share a filler word with the query. */
const RELEVANT_SHARE = 0.4;

/**
 * Lowercase without accents, so “planaenderung”, “horario” and “gorev” find
 * “Planänderung”, “Horário” and “görev”.
 */
export const foldText = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1');

/** Words of a question that say nothing about its subject, in every language of the site. */
const FILLER_WORDS = new Set(
  `a an and are can do does for how i in is it my of on or someone the to what where why
  das dem den der die ein eine einen ich im ist jemand jemanden kann man mein meine mit und wie wo was zu
  alguien como con cual de del donde el en es la las los me mi mis para por puedo que se un una y
  a au ce comment dans des du est et faire je le les ma mes mon ou peut pour quelqu quoi sur une
  bir birini bu icin mi mu nasil ne nerede ve`
    .split(/\s+/)
    .map(foldText),
);

const wordsOf = (text: string) => foldText(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** The words of a query worth looking for: all of them if it has nothing but filler words. */
function subjectWordsOf(query: string) {
  const words = [...new Set(wordsOf(query))];
  const subjects = words.filter((word) => !FILLER_WORDS.has(word));
  return subjects.length ? subjects : words;
}

function matchIn(words: readonly string[], token: string) {
  if (words.some((word) => word.startsWith(token))) return 1;
  return token.length > 2 && words.some((word) => word.includes(token)) ? INSIDE_WORD : 0;
}

export function searchHelp(entries: readonly HelpSearchEntry[], query: string, limit = 6) {
  const tokens = subjectWordsOf(query);
  if (!tokens.length) return [];

  const fields = entries.map((entry) => ({
    title: wordsOf(entry.title),
    keywords: wordsOf(entry.keywords ?? ''),
    text: wordsOf(entry.text),
    parent: wordsOf(entry.parent ?? ''),
  }));
  const scores = entries.map(() => 0);

  for (const token of tokens) {
    const matches = fields.map((field) =>
      Math.max(
        matchIn(field.title, token) * TITLE,
        matchIn(field.keywords, token) * KEYWORDS,
        matchIn(field.text, token) * TEXT,
        matchIn(field.parent, token) * PARENT,
      ),
    );
    // A word most entries hold, such as “select”, says little about what is meant.
    const found = matches.filter((score) => score > 0).length;
    const weight = Math.log(1 + entries.length / Math.max(found, 1));
    matches.forEach((score, index) => {
      scores[index] = (scores[index] ?? 0) + score * weight;
    });
  }

  const best = Math.max(...scores);
  return entries
    .map((entry, index) => ({ entry, score: scores[index] ?? 0 }))
    .filter(({ score }) => score > 0 && score >= best * RELEVANT_SHARE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
}

/** The sentence of `text` the query is about, or its first one. */
export function excerptOf(text: string, query: string) {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const tokens = subjectWordsOf(query);
  const hits = sentences.map((sentence) => {
    const words = wordsOf(sentence);
    return tokens.filter((token) => matchIn(words, token) > 0).length;
  });
  return (sentences[hits.indexOf(Math.max(...hits))] ?? '').trim();
}

/** A section's text in reading order, for the search. */
export const searchTextOf = (blocks: readonly HelpBlock[]) =>
  blocks
    .flatMap((block) => {
      if (typeof block === 'string') return block;
      if ('steps' in block) return block.steps;
      if ('list' in block) return block.list;
      if ('terms' in block) return block.terms.map(({ term, text }) => `${term}: ${text}`);
      if ('note' in block) return block.note;
      if ('shortcuts' in block) return block.shortcuts.map(({ text }) => `${text}.`);
      return [];
    })
    .map(plainHelpText)
    .join(' ');
