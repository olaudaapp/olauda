import type { RouteMeta } from 'vue-router';
import i18n, { chosenLocale } from '@/i18n';
import { ADMIN_PAGES } from '@/modules/admin/utils/adminPages';

/**
 * In the page's own language: while it is on its way, the page before it may
 * still show in another one.
 */
const translated = (key: string | undefined, { locale }: RouteMeta) =>
  key
    ? i18n.global.t(key, {}, { locale: locale ?? chosenLocale.value })
    : undefined;

/** What a page is called in the browser's tab. */
export function pageTitle(meta: RouteMeta): string | undefined {
  return meta.adminPage
    ? ADMIN_PAGES[meta.adminPage].label
    : translated(meta.title, meta);
}

/** The title AppHeader shows, for pages that have one there. */
export function headerTitle(meta: RouteMeta): string | undefined {
  return meta.adminPage
    ? ADMIN_PAGES[meta.adminPage].label
    : translated(meta.headerTitle, meta);
}
