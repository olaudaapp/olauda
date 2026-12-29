<script setup lang="ts" generic="Item extends object">
import { ChevronLeft } from '@lucide/vue';

/** The page of a single account or group, which steps back to its list. */
defineProps<{
  item: Item | null;
  state: 'loading' | 'ready' | 'not-found' | 'failed';
  listTitle: string;
  notFoundText: string;
  errorText: string;
}>();
const emit = defineEmits<{ leave: []; retry: [] }>();

defineSlots<{ default: (slot: { item: Item }) => unknown }>();
</script>

<template>
  <div class="flex min-h-full max-w-page flex-col">
    <BaseButton
      variant="ghost"
      :icon="ChevronLeft"
      class="self-start -ml-3 mb-2"
      @click="emit('leave')"
    >
      {{ listTitle }}
    </BaseButton>

    <BaseLoading v-if="state === 'loading' && !item" />
    <BaseEmptyState v-else-if="state === 'not-found'" class="flex-1">
      {{ notFoundText }}
    </BaseEmptyState>
    <BaseLoadError v-else-if="state === 'failed'" @retry="emit('retry')">
      {{ errorText }}
    </BaseLoadError>
    <div
      v-else-if="item"
      class="flex flex-col gap-8"
      :class="{ 'opacity-60 pointer-events-none': state === 'loading' }"
      :aria-busy="state === 'loading'"
    >
      <slot :item="item" />
    </div>
  </div>
</template>
