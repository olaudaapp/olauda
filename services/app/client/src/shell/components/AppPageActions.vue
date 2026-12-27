<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onScopeDispose,
  ref,
  watch,
} from 'vue';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import {
  usePageActionsHost,
  type PageActionSize,
} from '@/shell/composables/usePageActions';

/*
 * A page's actions, shown in AppHeader beside the sidebar and docked beside
 * the tab bar below it. `docked` lets the page shape them for either place;
 * `size` is the buttons' size there, as large as the tab bar beside them.
 * `native` says that the iOS app's system buttons show them: a button's menu
 * rendered beside it then opens from the system button itself
 * (nativePageActions.ts).
 */
withDefaults(
  defineProps<{
    /**
     * Places these actions after those of the page inside, for a layout whose
     * actions stay while its pages change. Beside the tab bar, they stand at
     * its end and the page's own at its start.
     */
    trailing?: boolean;
  }>(),
  { trailing: false },
);

defineSlots<{
  default(props: {
    docked: boolean;
    size: PageActionSize;
    native: boolean;
  }): unknown;
}>();

const host = usePageActionsHost();
const hasSidebar = useIsSidebarViewport();

// A page kept alive behind another one stays mounted, but its actions must
// not stay on screen with it.
const isShown = ref(true);
onActivated(() => {
  isShown.value = true;
});
onDeactivated(() => {
  isShown.value = false;
});

watch(
  isShown,
  (shown) => {
    host.count.value += shown ? 1 : -1;
  },
  { immediate: true },
);
onScopeDispose(() => {
  if (isShown.value) host.count.value--;
});

const size = computed<PageActionSize>(() =>
  hasSidebar.value ? 'md' : host.dockSize.value,
);

const isNative = computed(() => !hasSidebar.value && host.dockIsNative.value);

const target = computed(() =>
  hasSidebar.value ? host.headerTarget.value : host.dockTarget.value,
);
</script>

<template>
  <!-- Docked, the tab bar carries them over from the last page's actions. -->
  <Teleport v-if="isShown && target" :to="target">
    <Transition
      appear
      :css="hasSidebar"
      enter-active-class="transition-opacity duration-300 ease-out"
      enter-from-class="opacity-0"
    >
      <div
        class="pointer-events-auto flex items-center gap-2"
        :class="
          trailing
            ? 'order-last [translate:var(--end-actions-shift,none)]'
            : '[translate:var(--start-actions-shift,none)]'
        "
        data-page-actions
        :data-page-actions-trailing="trailing || undefined"
      >
        <slot :docked="!hasSidebar" :size="size" :native="isNative"></slot>
      </div>
    </Transition>
  </Teleport>
</template>
