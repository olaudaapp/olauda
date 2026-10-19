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
