<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ChevronRightIcon } from '@/common/icons';

defineProps<{
  heading: string;
  /** What is worth knowing at the heading already, such as when it is. */
  detail?: string | null;
  /** The page with all of it, if there is one yet. */
  to?: RouteLocationRaw;
}>();
</script>

<!-- One module of home: its heading leads to the page the module is taken from. -->
<template>
  <section class="flex flex-col">
    <h2 class="mb-2 flex">
      <!-- As wide as the page where there is no sidebar, since a thumb looks
           for the chevron at the edge; a pointer finds it behind the words. -->
      <component
        :is="to ? RouterLink : 'span'"
        :to="to"
        class="group relative flex min-w-0 items-center gap-1 rounded-md max-lg:flex-1 max-lg:justify-between"
        :class="{ 'touch-target after:min-h-11': to }"
      >
        <span class="min-w-0">
          {{ heading }}
          <span v-if="detail" class="font-medium text-on-ghost-muted">
            {{ detail }}
          </span>
        </span>
        <ChevronRightIcon
          v-if="to"
          :size="20"
          class="shrink-0 text-on-ghost-muted transition-hover group-hover:text-on-ghost group-active:text-on-ghost max-lg:mr-2.5"
          aria-hidden="true"
        />
      </component>
    </h2>

    <slot></slot>
  </section>
</template>
