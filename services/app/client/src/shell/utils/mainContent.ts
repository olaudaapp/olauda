/**
 * Moves focus to the start of the page's content, for the skip link and for a
 * page that replaced the one focus was on. The content is focusable only
 * meanwhile: otherwise every press on the page would move focus there too.
 */
export function focusMainContent(): void {
  const main = document.querySelector('main');
  if (!main) return;
  main.setAttribute('tabindex', '-1');
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), {
    once: true,
  });
  main.focus({ preventScroll: true });
}
