/**
 * The links of the app's domain the store apps open themselves
 * (nginx/render-app-links.sh, android/app/src/release/AndroidManifest.xml):
 * invites, requests to join and a group's pages.
 */
const APP_LINK_PATH = /^\/(?:invite\/(?:request\/)?[^/]+\/?|groups(?:\/.*)?)$/;

/**
 * Where in the app a link that opened it leads, or `null` for any link that is
 * not one of the app's pages, such as one another app made up. `appOrigin` is
 * the web app's address: the native apps run on an origin of their own.
 */
export function appLinkLocation(link: URL, appOrigin: string): string | null {
  if (link.origin !== appOrigin || !APP_LINK_PATH.test(link.pathname)) {
    return null;
  }
  return `${link.pathname}${link.search}${link.hash}`;
}
