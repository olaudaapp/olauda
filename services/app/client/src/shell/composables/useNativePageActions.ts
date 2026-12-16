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

/** What a button shows natively; a change to anything else is not sent. */
const SHOWN_ATTRIBUTES = [
  'aria-label',
  'disabled',
  'data-sf-symbol',
  'data-highlighted',
];

/**
 * Shows the page's actions, rendered out of sight in `container`, as the iOS
 * app's system glass buttons, and clicks the web button of the one tapped, so
 * it runs the same handler a tap on the web would. A menu it opens comes from
 * the glass button.
 */
export function useNativePageActions(
  container: MaybeRefOrGetter<HTMLElement | null>,
  options: {
    aboveBar: MaybeRefOrGetter<boolean>;
    hidden: MaybeRefOrGetter<boolean>;
  },
) {
  const ids = new WeakMap<HTMLButtonElement, string>();
  let lastId = 0;
  function idOf(button: HTMLButtonElement) {
    let id = ids.get(button);
    if (!id) {
      id = String(++lastId);
      ids.set(button, id);
    }
    return id;
  }

  let buttons = new Map<string, HTMLButtonElement>();
  const actions = shallowRef<NativePageAction[]>([]);
  let sent = '[]';

  function read() {
    const root = toValue(container);
    const read = root ? readPageActions(root, idOf) : [];
    buttons = new Map(read.map(({ action, button }) => [action.id, button]));
    const next = read.map(({ action }) => action);
    const serialized = JSON.stringify(next);
    if (serialized === sent) return;
    sent = serialized;
    actions.value = next;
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
    const button = buttons.get(id);
    if (!button || button.disabled) return;
    notePressOnNativeControl(button, anchor);
    button.click();
  });

  onScopeDispose(() => {
    nativePageActions.setHidden({ hidden: true, animated: true });
    nativePageActions.setActions({ actions: [], aboveBar: true });
    void listener.then((handle) => handle.remove());
  });
}
