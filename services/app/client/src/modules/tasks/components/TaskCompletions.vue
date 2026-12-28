<script setup lang="ts">
import { I18nT } from 'vue-i18n';

/** Says how many completed the task, once anyone besides the member did. */
defineProps<{
  others?: number;
  isChecked: boolean;
}>();
</script>

<template>
  <i18n-t
    v-if="others"
    scope="global"
    :keypath="
      isChecked ? 'tasks.completions.count_with_you' : 'tasks.completions.count'
    "
    :plural="others"
    tag="p"
    class="m-0 text-on-ghost-muted"
  >
    <template #count><BaseNumericText :value="others" /></template>
  </i18n-t>
</template>
