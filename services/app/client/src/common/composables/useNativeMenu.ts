import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  provide,
  ref,
  watch,
  type Ref,
} from 'vue';
import {
  canShowNativeMenus,
  describeNativeMenu,
  NATIVE_MENU_KEY,
  showNativeMenu,
  type NativeMenuSession,
} from '@/common/utils/nativeMenu';

interface NativeMenuOptions {
  title: () => string | undefined;
  cancel: () => void;
  close: () => void;
}

/**
 * In the iOS app a menu shows as the system's own wherever its content fits
 * one (nativeMenu.ts), decided anew each time it opens: the content renders out
 * of sight in `contentEl` first, and is read from there. A submenu's menu,
 * inside another one, follows the web menu it belongs to.
 */
export function useNativeMenu(
  isOpen: () => boolean,
  { title, cancel, close }: NativeMenuOptions,
): { isNative: Readonly<Ref<boolean>>; contentEl: Ref<HTMLElement | null> } {
  const isSubmenuMenu = inject(NATIVE_MENU_KEY, undefined) !== undefined;
  type Presentation = 'reading' | 'native' | 'web';
  const presentation = ref<Presentation>('web');
  const isNative = computed(() => presentation.value !== 'web');
  provide(NATIVE_MENU_KEY, isNative);

  const contentEl = ref<HTMLElement | null>(null);
  let session: NativeMenuSession | null = null;

  async function openNatively() {
    presentation.value = 'reading';
    await nextTick();
    if (!isOpen() || presentation.value !== 'reading') return;
    const content = contentEl.value && describeNativeMenu(contentEl.value);
    if (!content) {
      presentation.value = 'web';
      return;
    }
    presentation.value = 'native';
    const shown = showNativeMenu(content, title());
    session = shown;
    const picked = await shown.picked;
    // Closed, or opened again, in the meantime.
    if (session !== shown) return;
    session = null;
    const target = picked ? content.targets.get(picked) : undefined;
    if (target?.isConnected) target.click();
    // An item's handler closes the menu, unless the web one stays open after
    // it; the system's menu has closed either way.
    await nextTick();
    if (isOpen() && !session && presentation.value === 'native') {
      if (!target) cancel();
      close();
    }
  }

  watch(
    isOpen,
    (open) => {
      if (open) {
        if (!isSubmenuMenu && canShowNativeMenus()) void openNatively();
        return;
      }
      session?.dismiss();
      session = null;
      presentation.value = 'web';
    },
    { immediate: true },
  );

  onBeforeUnmount(() => session?.dismiss());

  return { isNative, contentEl };
}
