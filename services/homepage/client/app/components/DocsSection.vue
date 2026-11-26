<script setup lang="ts">
defineProps<{
  id: string;
  title: string;
}>();
</script>

<template>
  <section
    :id="id"
    :aria-labelledby="`${id}-title`"
    class="border-b border-ghost-border py-10 first:pt-0 last:border-b-0"
  >
    <h2 :id="`${id}-title`" class="font-display text-subtitle text-on-ghost">{{ title }}</h2>
    <div class="mt-4 max-w-prose leading-[1.7] text-on-ghost-muted">
      <slot />
    </div>
  </section>
</template>
