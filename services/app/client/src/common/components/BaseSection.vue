<script setup lang="ts">
/**
 * A part of a page or of a settings pane under its own heading. The page's own
 * title is a BasePageHeader.
 */
defineProps<{
  title: string;
  /** For what the heading labels, such as a list. */
  titleId?: string;
  /** What the part is for, where the title leaves that open. */
  description?: string;
}>();

defineSlots<{
  default(): unknown;
  /** One button or link on the heading's line. */
  action?(): unknown;
}>();
</script>

<template>
  <section class="flex flex-col gap-3">
    <div>
      <div class="flex items-center justify-between gap-2">
        <h3 :id="titleId" class="min-w-0">{{ title }}</h3>
        <!-- Taller than the heading, but not to be felt in the spacing. -->
        <div v-if="$slots.action" class="-my-2 shrink-0">
          <slot name="action"></slot>
        </div>
      </div>
      <p v-if="description" class="mt-1 type-prose">{{ description }}</p>
    </div>
    <slot></slot>
  </section>
</template>
