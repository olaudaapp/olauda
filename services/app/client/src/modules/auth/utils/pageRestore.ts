/**
 * Resolves once the browser's Back button brings this page back as it was
 * left. Nothing loads again then, so whatever waited for the page to go away
 * would wait for good.
 */
export function pageRestored(): Promise<void> {
  return new Promise((resolve) => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      window.removeEventListener('pageshow', onPageShow);
      resolve();
    };
    window.addEventListener('pageshow', onPageShow);
  });
}
