<script setup lang="ts">
defineProps<{
  id: string;
  title: string;
}>();
</script>

<template>
  <section :id="id" :aria-labelledby="`${id}-title`" class="pt-14 md:pt-24">
    <h2 :id="`${id}-title`" class="text-2xl md:text-3xl">{{ title }}</h2>
    <div class="mt-5 leading-[1.7] text-on-ghost-muted">
      <slot />
    </div>
  </section>
</template>
