import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    /** i18n key of the document title. */
    title?: string;
  }
}
