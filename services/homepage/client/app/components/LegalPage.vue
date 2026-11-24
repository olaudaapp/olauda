<script setup lang="ts">
defineProps<{
  title: string;
  description?: string;
}>();
</script>

<template>
  <PageIntro :title="title" :lede="description" />
  <div class="page page-grid pt-10 pb-section">
    <div class="col-span-12 lg:col-span-10">
      <slot />
    </div>
  </div>
</template>
