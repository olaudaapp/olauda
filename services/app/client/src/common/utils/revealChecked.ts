/** Scrolls an opened menu to the option that is chosen, once it is laid out. */
export function revealChecked(menu: Element | null | undefined): void {
  const checked = menu?.querySelector('[aria-checked="true"]');
  if (!checked) return;
  requestAnimationFrame(() => checked.scrollIntoView({ block: 'nearest' }));
}
