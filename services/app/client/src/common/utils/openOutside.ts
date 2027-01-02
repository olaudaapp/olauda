import { isNativeApp } from '@/api/platform';

/**
 * Opens a page outside the app from code, where there is no link to press: in a
 * new tab, or in the apps over what is on screen (ExternalLinkPlugin).
 */
export function openOutside(url: string) {
  // The apps catch the navigation before the page leaves. A new window needs a
  // press just before, which a pick in the system's menu doesn't count as.
  if (isNativeApp) window.location.assign(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}
