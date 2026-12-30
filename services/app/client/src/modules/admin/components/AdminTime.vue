<script setup lang="ts">
import { computed } from 'vue';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import { formatAgo, formatDateTime } from '@/modules/admin/utils/format';

const props = defineProps<{
  at: string;
}>();

const now = useMinuteClock();
const ago = computed(() => formatAgo(props.at, now.value));
</script>

<!-- How long ago something was, with the exact time under the pointer. -->
<template>
  <time
    :datetime="at"
    :title="formatDateTime(at)"
    class="md:whitespace-nowrap"
    >{{ ago }}</time
  >
</template>
