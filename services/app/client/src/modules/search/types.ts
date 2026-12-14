import type { Component } from 'vue';

/** The search's views: the full list, and the pickers some of its items open. */
export type SearchMode =
  'default' | 'add' | 'group' | 'theme' | 'language' | 'personalization';

/** Options show a check on the one in effect. */
export type SearchItemKind = 'link' | 'action' | 'option';

interface SearchItemDisplay {
  /** Unique within its view. */
  id: string;
  label: string;
  /** Searchable context for this result, such as a settings page or course. */
  parent?: string;
  description?: string;
  icon?: Component;
  avatar?: { name: string; picture?: string | null };
  kind: SearchItemKind;
  shortcut?: string[];
  checked?: boolean;
  /** Too specific for the unfiltered list; only shown once it matches a query. */
  searchOnly?: boolean;
}

/** A command closes search. Pickers keep it open. */
export type SearchItem = SearchItemDisplay &
  ({ run: () => unknown } | { opens: SearchMode });

export interface SearchSection {
  title?: string;
  items: SearchItem[];
}

export interface SearchView {
  title: string;
  placeholder: string;
  loading?: boolean;
  sections: SearchSection[];
  /** Heading over the ranked matches; without one they are listed untitled. */
  resultsTitle?: string;
}
