import type { RouteLocationRaw } from 'vue-router';
import type { AttentionItem } from '@/modules/admin/types';
import { ADMIN_PAGES } from './adminPages';

/** Where something that needs attention can be dealt with. */
export function attentionTarget({
  concern,
  area,
}: AttentionItem): RouteLocationRaw {
  if (concern === 'stolenSessions') {
    return {
      name: ADMIN_PAGES.log.route,
      query: { type: 'auth:refresh_token_reused' },
    };
  }
  const name = ADMIN_PAGES[area].route;
  return area === 'databases' && concern.startsWith('auth')
    ? { name, query: { database: 'auth' } }
    : { name };
}
