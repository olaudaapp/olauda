<script setup lang="ts" generic="Item extends object">
import { computed, type Ref } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { isNotFound } from '@/api/errors';
import { useStepBack } from '@/common/composables/useStepBack';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import AdminLoad from './AdminLoad.vue';

/** The page of a single account or group, which steps back to its list. */
const props = defineProps<{
  query: {
    data: Readonly<Ref<Item | undefined>>;
    error: Readonly<Ref<unknown>>;
    isFetching: Readonly<Ref<boolean>>;
    refetch: () => unknown;
  };
  list: { label: string; to: RouteLocationRaw };
  notFound: string;
  error: string;
}>();

defineSlots<{ default(props: { item: Item }): unknown }>();

const leave = useStepBack(() => props.list.to);
useHeaderOverlay(() => ({ title: props.list.label, back: leave }));
defineExpose({ leave });

const isGone = computed(
  () => !props.query.data.value && isNotFound(props.query.error.value),
);
</script>

<template>
  <BaseEmptyState v-if="isGone" class="flex-1">{{ notFound }}</BaseEmptyState>
  <AdminLoad v-else v-slot="{ data }" :query="query" :error="error">
    <div class="flex flex-col gap-10">
      <slot :item="data"></slot>
    </div>
  </AdminLoad>
</template>
