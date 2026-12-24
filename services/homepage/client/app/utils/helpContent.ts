import type { HelpArticleId, HelpLocale } from './help';

/** A key combination; `mod` is Command on a Mac and Ctrl elsewhere, `alt` is Option there. */
export interface HelpShortcut {
  keys: string[];
  text: string;
}

/**
 * One part of a section. Texts may hold `**names of controls**`,
 * `[links](article#section)` and `:icons:`, see helpText.ts.
 */
export type HelpBlock =
  | string
  | { steps: string[] }
  | { list: string[] }
  | { terms: { term: string; text: string }[] }
  | { note: string }
  | { shortcuts: HelpShortcut[] }
  | { widget: 'stores' };

export interface HelpContentSection {
  /** The section's anchor, the same in every language. */
  id: string;
  title: string;
  blocks: HelpBlock[];
}

export type HelpContent = readonly [HelpContentSection, ...HelpContentSection[]];

const FILES = import.meta.glob<HelpContent>('../../content/help/*/*.json', { import: 'default' });

/** An article's text; none for an article with a page of its own. */
export async function loadHelpContent(
  locale: HelpLocale,
  article: HelpArticleId,
): Promise<HelpContent | undefined> {
  return FILES[`../../content/help/${locale}/${article}.json`]?.();
}
