import { inject, provide, type InjectionKey, type Ref } from 'vue';

/** An expandable split view's list, which its detail can hide to take the whole width. */
export interface SplitViewList {
  isHidden: Readonly<Ref<boolean>>;
  toggle: () => void;
}

const splitViewListKey: InjectionKey<SplitViewList> = Symbol('splitViewList');

export function provideSplitViewList(list: SplitViewList) {
  provide(splitViewListKey, list);
}

/** The list of the expandable split view around the caller, if there is one. */
export function useSplitViewList(): SplitViewList | null {
  return inject(splitViewListKey, null);
}
