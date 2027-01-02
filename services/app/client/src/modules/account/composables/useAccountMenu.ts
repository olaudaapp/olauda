import { ref, computed, type Ref, type CSSProperties } from 'vue';
import { useRouter } from 'vue-router';
import { useEventListener, useElementBounding } from '@vueuse/core';
import { useMenuPosition } from '@/common/composables/useMenuPosition';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { openOutside } from '@/common/utils/openOutside';
import { useHelpLinks } from '@/shell/composables/useHelpLinks';

export function useAccountMenu(
  emit: (event: 'logout') => void,
  refs: {
    root: Ref<HTMLElement | null>;
    popupInner: Ref<HTMLElement | null>;
    baseMenu: Ref<{ startClose: () => void } | null>;
  },
) {
  const router = useRouter();
  const { helpUrl } = useHelpLinks();

  const open = ref(false);

  const menuStyles = useMenuPosition(refs.root, refs.popupInner, { offset: 8 });

  const { width: popupW } = useElementBounding(refs.popupInner);

  const isMobile = useIsMobileViewport();

  const popupStyle = computed<CSSProperties>(() => {
    if (!open.value) return {};
    if (isMobile.value) return {};

    const width = Math.min(300, popupW.value || 300);

    return { ...menuStyles.value, width: `${width}px` };
  });

  function cancel() {
    open.value = false;
  }

  function closeAnimated() {
    if (isMobile.value && refs.baseMenu.value) {
      refs.baseMenu.value.startClose();
    } else {
      cancel();
    }
  }

  function handleLogout() {
    emit('logout');
    closeAnimated();
  }

  function openPage(name: 'account-settings' | 'admin-overview') {
    void router.push({ name });
    closeAnimated();
  }

  function openHelp() {
    openOutside(helpUrl.value);
    closeAnimated();
  }

  function toggle() {
    if (open.value) closeAnimated();
    else open.value = true;
  }

  useEventListener(document, 'pointerdown', (e: PointerEvent) => {
    if (!open.value) return;
    const target = e.target as Node;
    if (refs.root.value?.contains(target)) return;
    if (refs.popupInner.value?.contains(target)) return;
    if (isMobile.value) return;
    cancel();
  });

  return {
    open,
    popupStyle,
    handleLogout,
    openPage,
    openHelp,
    toggle,
    cancel,
  };
}
