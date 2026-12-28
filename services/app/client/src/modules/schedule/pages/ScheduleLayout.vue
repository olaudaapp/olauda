<script setup lang="ts">
import { useSplitView } from '@/common/composables/useViewport';
import SchedulePage from './SchedulePage.vue';
const split = useSplitView();
</script>

<template>
  <BasePageStack
    :detail-parent="split ? SchedulePage : undefined"
    :root-page="['SchedulePage', 'RecapPage']"
    :pushed-route="['group-recap', 'group-schedule-lesson']"
  />
</template>
