<script setup lang="ts">
withDefaults(defineProps<{ rows?: number }>(), { rows: 3 });
</script>

<!-- In the place of BaseList rows with an icon and a description. -->
<template>
  <div class="list-bleed" aria-busy="true">
    <BaseList v-for="row in rows" :key="row" readonly :separator="row < rows">
      <template #icon><BaseSkeleton width="10" height="10" /></template>
      <template #label><BaseSkeleton height="4" class="max-w-32" /></template>
      <template #desc><BaseSkeleton height="3" class="max-w-48" /></template>
    </BaseList>
  </div>
</template>
