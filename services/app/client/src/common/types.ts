import type { Component } from 'vue';

/** A row of a settings-style navigation list. */
export interface NavListItem {
  id: string;
  label: string;
  icon: Component;
  count?: number;
  danger?: boolean;
  description?: string;
}

/** A section of a help popover; its text may be worded per input mode. */
export interface HelpSection {
  title: string;
  description: string | Record<'mouse' | 'touch', string>;
}

/** The template ref of a component whose root element code reads. */
export interface ComponentRootRef {
  $el: HTMLElement | null;
}

/** The template ref of a `BaseButton`: its root and the focus it exposes. */
export interface ButtonRef extends ComponentRootRef {
  focus: () => void;
}

/** The template ref of a `BaseMenu`: the element its floating panel is in. */
export interface MenuRef {
  menuEl: HTMLElement | null;
  /** On a phone, the sheet it opens as instead. */
  sheetEl?: HTMLElement | null;
}

/** A choice of a `BaseMenuSelect`. */
export interface MenuOption {
  value: string;
  label: string;
  icon?: Component;
}
