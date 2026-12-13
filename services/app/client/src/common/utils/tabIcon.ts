import type { Component } from 'vue';

/** Keep the same icon through the tab bar's expanded and collapsed forms. */
export function tabIcon(icon?: Component & { tabVariant?: Component }) {
  return icon?.tabVariant ?? icon;
}
