import {
  inject,
  provide,
  ref,
  shallowRef,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from 'vue';
import { clientPlatform } from '@/api/platform';

/**
 * Where AppLayout shows a page's actions: in AppHeader's row beside the
 * sidebar, otherwise beside the tab bar, where they stay in reach however far
 * the page is scrolled.
 */
export interface PageActionsHost {
  headerTarget: ShallowRef<HTMLElement | null>;
  dockTarget: ShallowRef<HTMLElement | null>;
  /** How many pages on screen show actions. */
  count: Ref<number>;
  /** The docked actions' size: as tall as the tab bar in the row they share. */
  dockSize: Ref<PageActionSize>;
  /** Whether the iOS app's system glass buttons show the docked actions. */
  dockIsNative: Ref<boolean>;
}

/**
 * 40px beside a bar that collapses into one button, and from `sm` on, where
 * the bar lays its tabs out in a 40px row. Below that, 48px beside one that
 * collapses into its icons or with no bar at all, 60px beside the full bar.
 */
export type PageActionSize = 'md' | 'lg' | 'xl';

/** Only Lucide's plus needs a larger box to match the other page actions. */
export const PLUS_ICON_CLASSES: Record<PageActionSize, string> =
  clientPlatform === 'ios'
    ? { md: '', lg: '', xl: '' }
    : { md: 'size-6', lg: 'size-7', xl: 'size-8' };

const PAGE_ACTIONS: InjectionKey<PageActionsHost> = Symbol('pageActions');

/** Lets the layout's pages put their actions into its header or tab bar. */
export function providePageActions() {
  const host: PageActionsHost = {
    headerTarget: shallowRef(null),
    dockTarget: shallowRef(null),
    count: ref(0),
    dockSize: ref('md'),
    dockIsNative: ref(false),
  };
  provide(PAGE_ACTIONS, host);
  return host;
}

export function usePageActionsHost() {
  const host = inject(PAGE_ACTIONS);
  if (!host) {
    throw new Error('Page actions need a layout that provides AppHeader');
  }
  return host;
}
