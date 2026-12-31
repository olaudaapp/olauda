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
  /**
   * A text it holds and is found by, too. Its row shows the words around a
   * match behind the description, or else how the text starts.
   */
  text?: string;
  icon?: Component;
  avatar?: { name: string; picture?: string | null; personId?: string };
  kind: SearchItemKind;
  shortcut?: string[];
  checked?: boolean;
  /** Too specific for the unfiltered list; only shown once it matches a query. */
  searchOnly?: boolean;
  /** The only group that has it. */
  groupId?: string;
  /**
   * Never listed as a recent search: a tab or menu leads there anyway, or a
   * slip of the finger would cost too much.
   */
  unsaved?: boolean;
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
  /** Forgets the recent searches, while those are listed. */
  clear?: () => void;
}
