import {
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';
import { useMutationObserver } from '@vueuse/core';
import { notePressOnNativeControl } from '@/common/utils/nativeMenu';
import {
  nativePageActions,
  readPageActions,
  type NativePageAction,
} from '@/shell/utils/nativePageActions';

/**
 * What a button, or an item of its menu, shows natively; a change to anything
 * else is not sent.
 */
const SHOWN_ATTRIBUTES = [
  'aria-label',
  'aria-haspopup',
  'aria-controls',
  'aria-checked',
  'disabled',
  'style',
  'data-sf-symbol',
  'data-compact-symbol',
  'data-highlighted',
  'data-menu-danger',
  'data-menu-custom-icon',
];

/**
 * Shows the page's actions, rendered out of sight in `container`, as the iOS
 * app's system glass buttons, and clicks the web button of the one tapped, so
 * it runs the same handler a tap on the web would. A menu it opens comes from
 * the glass button. A button whose menu is rendered beside it opens that menu
 * itself, and the menu item picked there is clicked instead.
 */
export function useNativePageActions(
  container: MaybeRefOrGetter<HTMLElement | null>,
  options: {
    aboveBar: MaybeRefOrGetter<boolean>;
    hidden: MaybeRefOrGetter<boolean>;
  },
) {
  const ids = new WeakMap<HTMLElement, string>();
  let lastId = 0;
  function idOf(element: HTMLElement) {
    let id = ids.get(element);
    if (!id) {
      id = String(++lastId);
      ids.set(element, id);
    }
    return id;
  }

  let targets = new Map<string, HTMLElement>();
  const actions = shallowRef<NativePageAction[]>([]);
  let sent = '[]';

  function read() {
    const root = toValue(container);
    const read = root
      ? readPageActions(root, idOf)
      : { actions: [], targets: new Map<string, HTMLElement>() };
    targets = read.targets;
    const serialized = JSON.stringify(read.actions);
    if (serialized === sent) return;
    sent = serialized;
    actions.value = read.actions;
  }

  useMutationObserver(() => toValue(container), read, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: SHOWN_ATTRIBUTES,
  });
  watch(() => toValue(container), read, { immediate: true, flush: 'post' });

  watch(
    [actions, () => toValue(options.aboveBar)],
    ([current, aboveBar]) =>
      nativePageActions.setActions({ actions: current, aboveBar }),
    { immediate: true },
  );
  watch(
    () => toValue(options.hidden),
    (hidden) => nativePageActions.setHidden({ hidden, animated: true }),
    { immediate: true },
  );

  const listener = nativePageActions.addListener('select', ({ id, anchor }) => {
    const target = targets.get(id);
    if (!target || target.matches(':disabled')) return;
    notePressOnNativeControl(target, anchor);
    target.click();
  });

  onScopeDispose(() => {
    nativePageActions.setHidden({ hidden: true, animated: true });
    nativePageActions.setActions({ actions: [], aboveBar: true });
    void listener.then((handle) => handle.remove());
  });
}
