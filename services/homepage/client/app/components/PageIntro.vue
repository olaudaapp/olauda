<script setup lang="ts">
defineProps<{
  eyebrow?: string;
  title: string;
  lede?: string;
}>();
</script>

<template>
  <section class="border-b border-ghost-border py-16 md:py-24">
    <div class="page">
      <p v-if="eyebrow" class="mb-6 text-sm font-medium text-on-ghost-muted">
        {{ eyebrow }}
      </p>
      <h1 class="max-w-4xl text-display">
        {{ title }}
      </h1>
      <p v-if="lede" class="mt-5 max-w-2xl text-lede text-on-ghost-muted">
        {{ lede }}
      </p>
    </div>
  </section>
</template>
