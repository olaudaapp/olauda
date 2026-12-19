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
 * Lets a page place a single-line notice centered in AppHeader's row when
 * there is room between the leading item and the page's actions, otherwise
 * falling back to rendering it below the header.
 */
export interface HeaderNoticeHost {
  target: ShallowRef<HTMLElement | null>;
  fits: Ref<boolean>;
  contentWidth: Ref<number>;
}

const HEADER_NOTICE: InjectionKey<HeaderNoticeHost> = Symbol('headerNotice');

export function provideHeaderNotice() {
  const host: HeaderNoticeHost = {
    target: shallowRef(null),
    fits: ref(false),
    contentWidth: ref(0),
  };
  provide(HEADER_NOTICE, host);
  return host;
}

export function useHeaderNoticeHost() {
  const host = inject(HEADER_NOTICE);
  if (!host) {
    throw new Error('Header notice needs a layout that provides AppHeader');
  }
  return host;
}
