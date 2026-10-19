<script setup lang="ts">
import type { Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';

export interface UnderlineTab {
  id: string;
  label: string;
  to: RouteLocationRaw;
  icon?: Component;
}

/**
 * Links between sibling pages, such as the lists of one directory, with the
 * current page underlined. They are links rather than ARIA tabs, since each
 * one opens a page of its own: it can be opened in a new tab, and the
 * history steps back through it.
 */
defineProps<{
  /** Names the navigation for assistive technology. */
  label: string;
  items: readonly UnderlineTab[];
  /** Set by the page, which may keep a tab current while it shows a subpage. */
  activeId: string;
}>();
</script>

<template>
  <nav :aria-label="label" class="border-b border-ghost-border">
    <ul class="-mb-px flex gap-6 overflow-x-auto scrollbar-hide">
      <li v-for="item in items" :key="item.id" class="flex">
        <RouterLink
          :to="item.to"
          :aria-current="item.id === activeId ? 'page' : undefined"
          class="group flex items-center gap-2 border-b-2 border-transparent py-3 font-medium whitespace-nowrap text-on-ghost-muted outline-none transition-hover hover:text-on-ghost aria-[current=page]:border-action aria-[current=page]:text-on-ghost focus-visible:text-on-ghost"
        >
          <component
            :is="item.icon"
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
    </ul>
  </nav>
</template>
