<script setup lang="ts">
import {
  computed,
  ref,
  provide,
  inject,
  watch,
  nextTick,
  onBeforeUnmount,
} from 'vue';
import { useEventListener, useTimeoutFn } from '@vueuse/core';
import { useScrollFade } from '@/common/composables/useScrollFade';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { useMenuDragRelease } from '@/common/composables/useMenuDragRelease';
import { useOverlayLayer } from '@/common/composables/useOverlayLayer';
import { ChevronLeft } from '@lucide/vue';
import { MENU_SHEET_KEY } from '@/common/utils/menuSheet';
import {
  canShowNativeMenus,
  describeNativeMenu,
  NATIVE_MENU_KEY,
  showNativeMenu,
  type NativeMenuSession,
} from '@/common/utils/nativeMenu';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    open?: boolean;
    /** Shown as a sticky heading at the top of the mobile sheet. */
    title?: string;
    /** Opens the mobile sheet above a fullscreen overlay; see BaseSheet. */
    elevated?: boolean;
    /** What screen readers announce: a list of choices, or a panel to work in. */
    role?: 'menu' | 'dialog';
    /**
     * Moves focus into the menu when it opens, so arrow keys work right away.
     * Off for a submenu, which opens as focus passes its item.
     */
    takesFocus?: boolean;
  }>(),
  {
    open: true,
    role: 'menu',
    takesFocus: true,
  },
);

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'close'): void;
  (e: 'after-leave'): void;
}>();

const isMobile = useIsMobileViewport();

// ─── The system's menu ───────────────────────────────────────────────────────

/*
 * In the iOS app the menu shows as the system's own wherever its content
 * fits one (nativeMenu.ts), decided anew each time it opens: the content
 * renders out of sight first, and is read from there. A submenu's menu, inside
 * another one, follows the web menu it belongs to.
 */
const isSubmenuMenu = inject(NATIVE_MENU_KEY, undefined) !== undefined;
type Presentation = 'reading' | 'native' | 'web';
const presentation = ref<Presentation>('web');
const isNative = computed(() => presentation.value !== 'web');
provide(NATIVE_MENU_KEY, isNative);
/** Open as the web's menu, on screen. */
const isWebOpen = computed(() => props.open && !isNative.value);

const nativeContentEl = ref<HTMLElement | null>(null);
let nativeSession: NativeMenuSession | null = null;

async function openNatively() {
  presentation.value = 'reading';
  await nextTick();
  if (!props.open || presentation.value !== 'reading') return;
  const content =
    nativeContentEl.value && describeNativeMenu(nativeContentEl.value);
  if (!content) {
    presentation.value = 'web';
    return;
  }
  presentation.value = 'native';
  const session = showNativeMenu(content, props.title);
  nativeSession = session;
  const picked = await session.picked;
  // Closed, or opened again, in the meantime.
  if (nativeSession !== session) return;
  nativeSession = null;
  const target = picked ? content.targets.get(picked) : undefined;
  if (target?.isConnected) target.click();
  // An item's handler closes the menu, unless the web one stays open after
  // it; the system's menu has closed either way.
  await nextTick();
  if (props.open && !nativeSession && presentation.value === 'native') {
    if (!target) emit('cancel');
    emit('close');
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      if (!isSubmenuMenu && canShowNativeMenus()) void openNatively();
      return;
    }
    nativeSession?.dismiss();
    nativeSession = null;
    if (isNative.value) {
      presentation.value = 'web';
      emit('after-leave');
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => nativeSession?.dismiss());

const desktopMenuCardRef = ref<{ menuEl: HTMLElement | null } | null>(null);
const sheetComponentRef = ref<{ sheetEl: HTMLElement | null } | null>(null);

const desktopMenuEl = computed(() => desktopMenuCardRef.value?.menuEl || null);
const sheetEl = computed(() => sheetComponentRef.value?.sheetEl || null);

function startClose() {
  emit('cancel');
  emit('close');
}

const activeMenuEl = () =>
  isMobile.value ? sheetEl.value : desktopMenuEl.value;

useMenuDragRelease(activeMenuEl);

/**
 * Whether the control in focus was reached with the keyboard. A text field
 * shows its focus however it came, so it says nothing.
 */
const hasKeyboardFocus = () =>
  !!document.activeElement?.matches(':focus-visible:not(input, textarea)');

useOverlayLayer(isWebOpen, {
  dismiss: startClose,
  element: activeMenuEl,
  coversPage: () => isMobile.value,
  // A select's menu starts on the option chosen, any other on its first item
  // when it was opened with the keyboard. A press leaves every item unmarked.
  initialFocus: () => {
    const menu = activeMenuEl();
    return (
      menu?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      (hasKeyboardFocus()
        ? menu?.querySelector<HTMLElement>('[data-menu-item]:enabled')
        : null)
    );
  },
  takesFocus: props.takesFocus,
});

// On the performance clock, like event time stamps.
let openedAt = 0;

watch(
  () => props.open,
  (open) => {
    if (open) openedAt = performance.now();
  },
);

useEventListener(window, 'pointerdown', (e: PointerEvent) => {
  if (!isWebOpen.value || isMobile.value || !desktopMenuEl.value) return;

  // A trigger may open the menu on the very press that is now reaching the
  // window (useMenuTrigger); that press must not close it again.
  if (openedAt > e.timeStamp) return;

  const target = e.target as Node | null;
  if (target && !desktopMenuEl.value.contains(target)) {
    startClose();
  }
});

useEventListener(window, 'contextmenu', (e: MouseEvent) => {
  if (
    props.open &&
    !isMobile.value &&
    desktopMenuEl.value &&
    !desktopMenuEl.value.contains(e.target as Node)
  ) {
    startClose();
  }
});

useEventListener(
  window,
  'scroll',
  (e: Event) => {
    if (!isWebOpen.value || isMobile.value) return;

    // Ignore scroll events originating from within the menu itself
    if (!desktopMenuEl.value?.contains(e.target as Node)) startClose();
  },
  { capture: true, passive: true },
);

interface StackEntry {
  id: string;
  label: string;
}

const viewStack = ref<StackEntry[]>([{ id: 'root', label: '' }]);
const activeViewId = computed(() => viewStack.value.at(-1)!.id);
const isAtRoot = computed(() => viewStack.value.length <= 1);
const sheetTitle = computed(() =>
  isAtRoot.value ? props.title : viewStack.value.at(-1)!.label || props.title,
);
const submenuTarget = ref<HTMLElement | null>(null);

function pushView(id: string, label: string) {
  viewStack.value = [...viewStack.value, { id, label }];
}
function popView() {
  if (viewStack.value.length > 1) {
    viewStack.value = viewStack.value.slice(0, -1);
  }
}

provide(MENU_SHEET_KEY, { activeViewId, pushView, popView, submenuTarget });

const menuHeight = ref<number | 'auto'>('auto');
const rootViewEl = ref<HTMLElement | null>(null);
const subViewEl = ref<HTMLElement | null>(null);

watch(activeViewId, async (newId, oldId) => {
  if (!isMobile.value) return;
  if (newId === oldId || !props.open) return;

  const container = rootViewEl.value?.parentElement;
  if (!container || !rootViewEl.value || !subViewEl.value) return;

  const startHeight = container.getBoundingClientRect().height;
  menuHeight.value = startHeight;

  void container.offsetHeight;

  await nextTick();

  requestAnimationFrame(() => {
    const targetEl = newId === 'root' ? rootViewEl.value : subViewEl.value;
    if (targetEl) {
      const targetHeight = targetEl.getBoundingClientRect().height;
      menuHeight.value = targetHeight;

      setTimeout(() => {
        if (menuHeight.value === targetHeight) {
          menuHeight.value = 'auto';
        }
      }, 350);
    }
  });
});

// Back to the root view once the sheet has closed; a reopen in the meantime
// keeps the view it shows.
const { start: resetViewAfterClose, stop: keepView } = useTimeoutFn(
  () => {
    viewStack.value = [{ id: 'root', label: '' }];
    menuHeight.value = 'auto';
  },
  300,
  { immediate: false },
);

watch(
  () => props.open,
  (newOpen) => {
    if (newOpen) keepView();
    else if (isMobile.value) resetViewAfterClose();
  },
);

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([tabindex="-1"]), select, textarea, [tabindex]:not([tabindex="-1"])';

function isInActiveView(el: HTMLElement) {
  if (!isMobile.value) return true;
  const hiddenView =
    activeViewId.value === 'root' ? subViewEl.value : rootViewEl.value;
  return !hiddenView?.contains(el);
}

// Arrow keys move through the items in a loop.
function handleKeydown(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const target = e.target as HTMLElement;
  const isMenuInteraction =
    !!desktopMenuEl.value?.contains(target) ||
    !!sheetEl.value?.contains(target);
  const menuContainer = activeMenuEl();
  if (!isMenuInteraction || !menuContainer) return;

  const items = Array.from(
    menuContainer.querySelectorAll<HTMLElement>(FOCUSABLE),
  ).filter(
    (el) => el.offsetWidth > 0 && el.offsetHeight > 0 && isInActiveView(el),
  );
  if (items.length === 0) return;

  e.preventDefault();
  const current = items.indexOf(target);
  const step = e.key === 'ArrowDown' ? 1 : -1;
  const next =
    current === -1
      ? step > 0
        ? 0
        : items.length - 1
      : (current + step + items.length) % items.length;
  items[next]?.focus();
}

useEventListener(
  () => (props.open ? document : null),
  'keydown',
  handleKeydown,
);

const desktopScrollEl = ref<HTMLElement | null>(null);
const mobileScrollEl = ref<HTMLElement | null>(null);

const activeScrollEl = computed(() =>
  isMobile.value ? mobileScrollEl.value : desktopScrollEl.value,
);

const {
  fadeMask,
  fadeStart: showTopFade,
  onScroll: handleScroll,
} = useScrollFade(activeScrollEl, { relayout: [activeViewId] });

defineExpose({ menuEl: desktopMenuEl, sheetEl, startClose });
</script>

<template>
  <div v-if="open && isNative" ref="nativeContentEl" hidden>
    <slot></slot>
  </div>

  <BaseMenuCard
    ref="desktopMenuCardRef"
    :open="isWebOpen && !isMobile"
    v-bind="$attrs"
    :role="role"
    :aria-label="title"
    :aria-orientation="role === 'menu' ? 'vertical' : undefined"
    tabindex="-1"
    @after-leave="emit('after-leave')"
  >
    <div
      ref="desktopScrollEl"
      class="flex-1 overflow-y-auto overflow-x-hidden p-1 max-h-[min(70vh,400px)] gap-0 flex flex-col items-stretch list-fade"
      :style="{ '--menu-fade-mask': fadeMask }"
      @scroll="handleScroll"
    >
      <slot></slot>
    </div>
  </BaseMenuCard>

  <BaseSheet
    v-if="isMobile"
    ref="sheetComponentRef"
    :open="isWebOpen"
    :elevated="elevated"
    layer="menu"
    :role="role"
    :aria-label="title"
    :aria-orientation="role === 'menu' ? 'vertical' : undefined"
    tabindex="-1"
    @cancel="startClose"
    @after-leave="emit('after-leave')"
  >
    <!-- Pulled up over the sheet scroller's top padding, so content scrolls
         up under the drag handle like in BaseModal's sheet. The sticky header
         then sits below the handle, thanks to the matching pt-6. -->
    <div
      ref="mobileScrollEl"
      class="-mt-6 pt-6 overflow-y-auto overflow-x-hidden max-h-[70vh]"
      @scroll="handleScroll"
    >
      <!-- Fade reaches up under the handle to the scrollers' edges; the sheet
           scroller's clip rounds its corners. Below the header it only covers
           the views' empty p-1 padding, so nothing is blurred until the
           content is scrolled. Only rendered once scrolled, sparing the
           backdrop filters when there is nothing underneath. -->
      <div class="sticky top-0 z-10">
        <BaseScrollFade
          v-show="showTopFade"
          color="var(--color-surface)"
          class="inset-x-0 -top-6 -bottom-1"
        />

        <!-- Styled like the email heading of AccountMenu's sheet. -->
        <div
          v-if="title"
          class="px-4 pb-2 text-center font-semibold text-base text-on-ghost truncate"
        >
          {{ sheetTitle }}
        </div>

        <div
          class="transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] overflow-hidden"
          :class="
            !isAtRoot
              ? 'max-h-11 opacity-100 pointer-events-auto mt-1'
              : 'max-h-0 opacity-0 pointer-events-none mt-0'
          "
        >
          <BaseButton
            variant="ghost"
            :icon="ChevronLeft"
            class="ml-1 w-fit"
            @click="popView"
            >{{ t('common.actions.back') }}</BaseButton
          >
        </div>
      </div>

      <div
        class="relative overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-[height]"
        :style="{ height: menuHeight === 'auto' ? 'auto' : `${menuHeight}px` }"
      >
        <div
          ref="rootViewEl"
          class="w-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          :class="
            activeViewId === 'root'
              ? 'relative translate-x-0 opacity-100 pointer-events-auto'
              : 'absolute top-0 left-0 -translate-x-8 opacity-0 pointer-events-none'
          "
        >
          <div class="p-1">
            <slot></slot>
          </div>
        </div>

        <div
          ref="subViewEl"
          class="w-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          :class="
            activeViewId !== 'root'
              ? 'relative translate-x-0 opacity-100 pointer-events-auto'
              : 'absolute top-0 left-0 translate-x-8 opacity-0 pointer-events-none'
          "
        >
          <div ref="submenuTarget" class="p-1"></div>
        </div>
      </div>
    </div>
  </BaseSheet>
</template>

<style>
.list-fade {
  -webkit-mask-image: var(--menu-fade-mask, none);
  mask-image: var(--menu-fade-mask, none);
}
</style>
