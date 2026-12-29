import type { Component } from 'vue';

/** A page of some settings, opened by the route's `tab` and `subTab`. */
export interface SettingsPage {
  tab: string;
  subTab?: string;
  /** The translation key of its title. */
  label: string;
  /** That of what is in it, where its title alone leaves that open. */
  description?: string;
  icon: Component;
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
