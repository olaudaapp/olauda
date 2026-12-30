import { onBeforeUnmount, shallowReactive, watchEffect, type Ref } from 'vue';
import { useElementSize } from '@vueuse/core';

/**
 * The height of every mounted bar. The group's bar stays mounted without a
 * height where the superadmin pages show theirs, so neither may speak for both.
 */
const heights = shallowReactive(new Map<symbol, number>());

/**
 * Publishes the bar's height as `--tab-bar-height`, which pages pad their
 * bottom by, so nothing ends up permanently behind the bar. Measured rather
 * than derived from tokens: the bar's height depends on the device's safe
 * area and the user's font size.
 */
export function useTabBarHeight(barEl: Ref<HTMLElement | null>) {
  const { height } = useElementSize(
    barEl,
    { width: 0, height: 0 },
    { box: 'border-box' },
  );

  const bar = Symbol('tabBar');
  watchEffect(() => {
    heights.set(bar, height.value);
  });
  watchEffect(() => {
    document.documentElement.style.setProperty(
      '--tab-bar-height',
      `${Math.max(0, ...heights.values())}px`,
    );
  });

  onBeforeUnmount(() => {
    heights.delete(bar);
    if (!heights.size) {
      document.documentElement.style.removeProperty('--tab-bar-height');
    }
  });
}
