<script setup lang="ts">
import { onDeactivated } from 'vue';
import type { ListFilter } from '@/modules/admin/types';

defineProps<{ open: boolean; filters: readonly ListFilter[] }>();

const emit = defineEmits<{
  close: [];
  change: [key: string, value: string];
}>();

// The lists stay alive behind other pages, over which it must not stay open.
onDeactivated(() => emit('close'));

defineSlots<{
  /** Filters that are no choice between a few values, such as days. */
  default?(): unknown;
}>();
</script>

<!-- What narrows a list down, on a phone, like the filters of the tasks. -->
<template>
  <BaseModal title="Filters" :open="open" sheet @cancel="emit('close')">
    <template #content>
      <div class="list-bleed [--list-inset:--spacing(4)]">
        <BaseList
          v-for="(filter, index) in filters"
          :key="filter.key"
          :label="filter.label"
          select
          :options="filter.options"
          :model-value="filter.value"
          :separator="index < filters.length - 1 || !!$slots.default"
          @update:model-value="(value) => emit('change', filter.key, value)"
        />
      </div>
      <slot></slot>
    </template>
  </BaseModal>
</template>
