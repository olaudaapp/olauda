<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import { ChevronRight } from '@lucide/vue';

defineProps<{
  heading: string;
  /** What is worth knowing at the heading already, such as when it is. */
  detail?: string | null;
  /** The page with all of it. */
  to: RouteLocationRaw;
}>();
</script>

<!-- One module of home: its heading leads to the page the module is taken from. -->
<template>
  <section class="flex flex-col">
    <BasePageHeader class="mb-2! cursor-pointer" @click="$router.push(to)">
      {{ heading }}
      <span v-if="detail" class="font-medium text-on-ghost-muted">
        {{ detail }}
      </span>
      <template #action>
        <div class="size-10 flex items-center justify-center">
          <ChevronRight :size="20" class="text-on-ghost-muted" />
        </div>
      </template>
    </BasePageHeader>

    <div class="flex w-full max-w-192 flex-col mx-auto">
      <slot></slot>
    </div>
  </section>
</template>
