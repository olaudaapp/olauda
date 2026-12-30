<script setup lang="ts" generic="Data extends object">
import { computed, type Ref } from 'vue';

/** What a page shows of a query: its data, or that it loads or failed to. */
const props = defineProps<{
  query: {
    data: Readonly<Ref<Data | undefined>>;
    error: Readonly<Ref<unknown>>;
    isFetching: Readonly<Ref<boolean>>;
    refetch: () => unknown;
  };
  /** Says what could not be loaded, and why where the error tells. */
  error: string | ((error: unknown) => string);
}>();

defineSlots<{ default(props: { data: Data }): unknown }>();

const data = computed(() => props.query.data.value);
const failed = computed(
  () => !!props.query.error.value && !props.query.isFetching.value,
);
const message = computed(() =>
  typeof props.error === 'string'
    ? props.error
    : props.error(props.query.error.value),
);
</script>

<template>
  <slot v-if="data !== undefined" :data="data"></slot>
  <BaseLoadError v-else-if="failed" @retry="query.refetch()">
    {{ message }}
  </BaseLoadError>
  <BaseLoading v-else />
</template>
