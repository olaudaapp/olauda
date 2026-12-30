<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

defineProps<{ to: RouteLocationRaw }>();
</script>

<!-- A name within other text that leads to its page, also above a row that is a
     link as a whole. Without a pointer to show it by, it is underlined from the
     start. -->
<template>
  <RouterLink
    :to="to"
    class="relative underline-offset-2 hover:underline max-lg:py-1.5 max-lg:underline"
    ><slot></slot
  ></RouterLink>
</template>
