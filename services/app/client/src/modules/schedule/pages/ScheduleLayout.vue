<script setup lang="ts">
import { useSplitView } from '@/common/composables/useViewport';
import SchedulePage from './SchedulePage.vue';
const split = useSplitView();
</script>

<template>
  <BasePageStack
    :detail-parent="split ? SchedulePage : undefined"
    root-page="SchedulePage"
    pushed-route="group-schedule-lesson"
  />
</template>
