<script setup lang="ts">
defineProps<{
  /** Something is wrong or was done against it. */
  danger?: boolean;
}>();
</script>

<!-- What sets an account or a group apart, beside its name. -->
<template>
  <span
    class="ml-2 shrink-0 text-xs font-semibold whitespace-nowrap"
    :class="danger ? 'text-danger' : 'text-accent'"
    ><slot></slot
  ></span>
</template>
