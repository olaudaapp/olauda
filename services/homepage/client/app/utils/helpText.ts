/** A piece of a help text, as its marks split it. */
export type HelpTextPart =
  | { kind: 'text' | 'strong'; text: string }
  | { kind: 'link'; text: string; target: string }
  | { kind: 'icon'; name: string };

const MARKS =
  /\*\*(?<strong>.+?)\*\*|\[(?<link>[^\]]+)\]\((?<target>[^)]+)\)|:(?<icon>[a-z]+(?:-[a-z]+)*):/g;

/**
 * Splits a text at its marks: `**control**`, `[text](target)` and `:icon:`.
 * A link's target is an article with an optional section (`tasks#add`),
 * another page of the site (`page:contact`) or a full address.
 */
export function parseHelpText(text: string): HelpTextPart[] {
  const parts: HelpTextPart[] = [];
  let end = 0;

  for (const match of text.matchAll(MARKS)) {
    if (match.index > end) parts.push({ kind: 'text', text: text.slice(end, match.index) });
    end = match.index + match[0].length;

    const { strong, link, target, icon } = match.groups ?? {};
    if (strong) parts.push({ kind: 'strong', text: strong });
    else if (link && target) parts.push({ kind: 'link', text: link, target });
    else if (icon) parts.push({ kind: 'icon', name: icon });
  }

  if (end < text.length) parts.push({ kind: 'text', text: text.slice(end) });
  return parts;
}

/** The text as it reads, without its marks. */
export const plainHelpText = (text: string) =>
  parseHelpText(text)
    .map((part) => (part.kind === 'icon' ? '' : part.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
