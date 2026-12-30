<script setup lang="ts">
/**
 * Tells password managers whose password a form takes when it doesn't ask for
 * the address. Out of sight instead of `display: none`, which some of them
 * skip.
 */
defineProps<{
  email: string;
}>();
</script>

<template>
  <input
    type="email"
    autocomplete="username"
    readonly
    tabindex="-1"
    aria-hidden="true"
    class="sr-only"
    :value="email"
  />
</template>
