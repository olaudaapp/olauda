import 'vue-router';
import type { SupportedLocale } from '@/i18n';
import type { AdminPageId } from '@/modules/admin/utils/adminPages';

declare module 'vue-router' {
  interface RouteMeta {
    /** i18n key of the document title. */
    title?: string;
    /**
     * i18n key of the title AppHeader shows in place of the group's name,
     * for pages whose own heading would scroll away under it.
     */
    headerTitle?: string;
    /**
     * The page shows its title as an `h1` of its own. Every other page gets a
     * hidden one from AppLayout, so each has exactly one to jump to.
     */
    ownHeading?: boolean;
    /**
     * The page paints its own scroll backdrop under the header, which then
     * stays opaque instead of fading the content scrolling under it. `'phone'`
     * limits this to phone viewports.
     */
    headerBackdrop?: boolean | 'phone';
    /**
     * Routes are private by default, so a route that forgets this stays
     * behind the login. `public` is open to everyone, `guest` only to
     * signed-out visitors (signed-in ones are sent home).
     */
    access?: 'public' | 'guest';
    requiresSuperAdmin?: boolean;
    fullWidth?: boolean;
    /**
     * The page runs to the screen's edges instead of a centered column, so
     * the header's row does too and its title stays above the page's start.
     */
    edgeToEdge?: boolean;
    /** The navigation entry shown as active, when not the route's own. */
    navItem?: string;
    /** The superadmin page this is or belongs to, which also names it. */
    adminPage?: AdminPageId;
    /**
     * The only language the page exists in. Everything around it is shown in
     * it as well, whatever language the user chose.
     */
    locale?: SupportedLocale;
    /** The page puts the window where it belongs itself on every entry. */
    restoresScroll?: boolean;
  }
}
