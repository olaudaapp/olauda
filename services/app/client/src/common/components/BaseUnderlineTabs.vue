<script setup lang="ts">
import { onMounted, useTemplateRef, watch, type Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { useResizeObserver } from '@vueuse/core';
import { GLIDE_EASING, prefersReducedMotion } from '@/common/utils/motion';
import { tabIcon } from '@/common/utils/tabIcon';
import { clamp } from '@/common/utils/clamp';

export interface UnderlineTab {
  id: string;
  label: string;
  to: RouteLocationRaw;
  icon?: Component;
}

const INDICATOR_MS = 300;

/**
 * Links between sibling pages, such as the lists of one directory, with the
 * current page underlined. They are links rather than ARIA tabs, since each
 * one opens a page of its own: it can be opened in a new tab, and the
 * history steps back through it.
 */
const props = defineProps<{
  /** Names the navigation for assistive technology. */
  label: string;
  items: readonly UnderlineTab[];
  /** Set by the page, which may keep a tab current while it shows a subpage. */
  activeId: string;
}>();

const listRef = useTemplateRef<HTMLUListElement>('list');
const indicatorRef = useTemplateRef<HTMLLIElement>('indicator');
let hasPositioned = false;

function activeItemElement() {
  const list = listRef.value;
  if (!list) return null;
  const index = props.items.findIndex((item) => item.id === props.activeId);
  if (index < 0) return null;
  const el = list.children[index];
  return el instanceof HTMLElement ? el : null;
}

function revealActive(el: HTMLElement, smooth: boolean) {
  const list = listRef.value;
  if (!list) return;
  const max = list.scrollWidth - list.clientWidth;
  if (max <= 0) return;

  const target = el.offsetLeft + el.offsetWidth / 2 - list.clientWidth / 2;
  list.scrollTo({
    left: clamp(target, 0, max),
    behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
  });
}

function updateIndicator(animate: boolean) {
  const indicator = indicatorRef.value;
  if (!indicator) return;

  const active = activeItemElement();
  if (!active || active.offsetWidth <= 0) {
    indicator.style.opacity = '0';
    hasPositioned = false;
    return;
  }

  const shouldAnimate = animate && hasPositioned && !prefersReducedMotion();
  indicator.style.transition = shouldAnimate
    ? `transform ${INDICATOR_MS}ms ${GLIDE_EASING}`
    : 'none';
  indicator.style.transform = `translate3d(${active.offsetLeft}px, 0, 0) scaleX(${active.offsetWidth})`;
  indicator.style.opacity = '1';
  hasPositioned = true;

  revealActive(active, shouldAnimate);
}

onMounted(() => updateIndicator(false));
watch(
  () => props.activeId,
  () => updateIndicator(true),
  { flush: 'post' },
);
watch(
  () => props.items,
  () => updateIndicator(false),
  { flush: 'post' },
);
useResizeObserver(listRef, () => updateIndicator(false));
</script>

<template>
  <nav :aria-label="label" class="border-b border-ghost-border">
    <ul
      ref="list"
      class="relative -mb-px flex gap-6 overflow-x-auto scrollbar-hide"
    >
      <li v-for="item in items" :key="item.id" class="flex shrink-0">
        <RouterLink
          :to="item.to"
          :aria-current="item.id === activeId ? 'page' : undefined"
          class="group flex items-center gap-2 border-b-2 border-transparent py-3 font-medium whitespace-nowrap text-on-ghost-muted outline-none transition-hover hover:text-on-ghost aria-[current=page]:text-on-ghost focus-visible:text-on-ghost forced-colors:aria-[current=page]:border-[Highlight]"
        >
          <component
            :is="tabIcon(item.icon)"
            v-if="item.icon"
            class="shrink-0"
            :size="18"
            :stroke-width="1.8"
            aria-hidden="true"
          />
          <span
            class="rounded-md group-focus-visible:ring-2 group-focus-visible:ring-focus"
            >{{ item.label }}</span
          >
        </RouterLink>
      </li>
      <li
        ref="indicator"
        role="presentation"
        class="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-action opacity-0 forced-colors:hidden"
        aria-hidden="true"
      ></li>
    </ul>
  </nav>
</template>
