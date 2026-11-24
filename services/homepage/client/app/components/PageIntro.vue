<script setup lang="ts">
defineProps<{
  eyebrow?: string;
  title: string;
  lede?: string;
}>();
</script>

<template>
  <section class="border-b border-ghost-border pt-14 pb-12 md:pt-20 md:pb-16">
    <div class="page">
      <p
        v-if="eyebrow"
        class="mb-4 text-xs font-semibold tracking-[0.08em] text-accent uppercase animate-enter"
      >
        {{ eyebrow }}
      </p>
      <h1 class="max-w-4xl text-display animate-enter" style="--enter-delay: 40ms">
        {{ title }}
      </h1>
      <p
        v-if="lede"
        class="mt-5 max-w-2xl text-lede text-on-ghost-muted animate-enter"
        style="--enter-delay: 90ms"
      >
        {{ lede }}
      </p>
    </div>
  </section>
</template>
