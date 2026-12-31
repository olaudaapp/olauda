import {
  normalizeSearchText,
  rankByQuery,
  type SearchField,
} from '@/common/utils/searchRank';
import type {
  SearchItem,
  SearchSection,
  SearchView,
} from '@/modules/search/types';
import { PASSAGE_LENGTH, passageAround } from './passage';

/** Kept while a query is typed, during which the items stay the same. */
const normalizedTexts = new WeakMap<SearchItem, string>();

function normalizedTextOf(item: SearchItem): string {
  const known = normalizedTexts.get(item);
  if (known !== undefined) return known;
  const text = normalizeSearchText(item.text ?? '');
  normalizedTexts.set(item, text);
  return text;
}

function searchFields(item: SearchItem): SearchField[] {
  const { label, parent = '', description = '', text = '' } = item;
  return [
    { text: label, weight: 1 },
    { text: parent, weight: 0.7 },
    { text: description, weight: 0.5 },
    // The start of a text often names what it is about, so it allows typos.
    { text: text.slice(0, PASSAGE_LENGTH), weight: 0.5 },
    { text: normalizedTextOf(item), weight: 0.4, literal: true },
  ];
}

/** With what its row shows of its text. */
function described(item: SearchItem, query: string): SearchItem {
  if (!item.text) return item;
  return {
    ...item,
    description: [item.description, passageAround(item.text, query)]
      .filter(Boolean)
      .join(', '),
  };
}

/** Enough to find anything worth typing for, few enough to render on every keystroke. */
export const MAX_RESULTS = 50;

/**
 * What `view` lists for `query`. Browsing keeps the view's sections without
 * their search-only items; searching ranks every item into a single section
 * of the best `MAX_RESULTS`.
 */
export function visibleSections(
  view: SearchView,
  query: string,
): SearchSection[] {
  if (!query.trim()) {
    return view.sections
      .map((section) => ({
        ...section,
        items: section.items
          .filter((item) => !item.searchOnly)
          .map((item) => described(item, '')),
      }))
      .filter((section) => section.items.length);
  }

  const matches = rankByQuery(
    view.sections.flatMap((section) => section.items),
    query,
    searchFields,
  )
    .slice(0, MAX_RESULTS)
    .map((item) => described(item, query));
  return matches.length ? [{ title: view.resultsTitle, items: matches }] : [];
}

/** The DOM id of an item's option, for `aria-activedescendant`. */
export function optionElementId(listboxId: string, item: SearchItem): string {
  return `${listboxId}-${item.id}`;
}
