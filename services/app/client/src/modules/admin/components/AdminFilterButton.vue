<script setup lang="ts">
import { ListFilter } from '@lucide/vue';

defineProps<{
  /** Something is filtered out, which the button alone tells on a phone. */
  active: boolean;
}>();
</script>

<!-- Opens the filters on a phone, which has no room to show them. -->
<template>
  <BaseIconButton
    label="Filters"
    :state-label="active ? 'Filters, active' : 'Filters'"
    :icon="ListFilter"
    surface
    :variant="active ? 'action' : 'ghost'"
  />
</template>
