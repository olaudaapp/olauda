import {
  inject,
  provide,
  ref,
  shallowRef,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from 'vue';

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
  /** Whether the docked actions share the full tab bar's row, at its height. */
  isDockInline: Ref<boolean>;
}

const PAGE_ACTIONS: InjectionKey<PageActionsHost> = Symbol('pageActions');

/** Lets the layout's pages put their actions into its header or tab bar. */
export function providePageActions() {
  const host: PageActionsHost = {
    headerTarget: shallowRef(null),
    dockTarget: shallowRef(null),
    count: ref(0),
    isDockInline: ref(false),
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
