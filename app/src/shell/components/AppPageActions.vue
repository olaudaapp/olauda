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
 */
withDefaults(
  defineProps<{
    /**
     * Places these actions after those of the page inside, at the outer end,
     * for a layout whose actions stay while its pages change.
     */
    trailing?: boolean;
  }>(),
  { trailing: false },
);

defineSlots<{
  default(props: { docked: boolean; size: PageActionSize }): unknown;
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

const target = computed(() =>
  hasSidebar.value ? host.headerTarget.value : host.dockTarget.value,
);
</script>

<template>
  <!-- Docked, they pop in by scale alone: opacity would cut their glass off
       from the page behind it until the transition ended. -->
  <Teleport v-if="isShown && target" :to="target">
    <Transition
      appear
      :enter-active-class="
        hasSidebar
          ? 'transition-opacity duration-300 ease-out'
          : 'transition-[scale] duration-600 ease-(--ease-spring)'
      "
      :enter-from-class="hasSidebar ? 'opacity-0' : 'scale-0'"
    >
      <div
        class="flex origin-right items-center gap-2"
        :class="{ 'order-last': trailing }"
      >
        <slot :docked="!hasSidebar" :size="size"></slot>
      </div>
    </Transition>
  </Teleport>
</template>
