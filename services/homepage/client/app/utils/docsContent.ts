import type { DocsArticleId, DocsLocale } from './docs';

/** A key combination; `mod` is Command on a Mac and Ctrl elsewhere, `alt` is Option there. */
export interface DocsShortcut {
  keys: string[];
  text: string;
}

/**
 * One part of a section. Texts may hold `**names of controls**`,
 * `[links](article#section)` and `:icons:`, see docsText.ts.
 */
export type DocsBlock =
  | string
  | { steps: string[] }
  | { list: string[] }
  | { terms: { term: string; text: string }[] }
  | { note: string }
  | { shortcuts: DocsShortcut[] }
  | { widget: 'stores' };

export interface DocsContentSection {
  /** The section's anchor, the same in every language. */
  id: string;
  title: string;
  blocks: DocsBlock[];
}

export type DocsContent = readonly [DocsContentSection, ...DocsContentSection[]];

const FILES = import.meta.glob<DocsContent>('../../content/docs/*/*.json', { import: 'default' });

/** An article's text; none for an article with a page of its own. */
export async function loadDocsContent(
  locale: DocsLocale,
  article: DocsArticleId,
): Promise<DocsContent | undefined> {
  return FILES[`../../content/docs/${locale}/${article}.json`]?.();
}
