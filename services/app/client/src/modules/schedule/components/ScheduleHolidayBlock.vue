<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

defineProps<{
  /** A column, or on a phone the whole width, times included. */
  gridColumn: string;
  name: string;
  /** The holiday's kind, or how long until it begins or school starts. */
  detail: string;
  /** Where the day off is changed, for who may do so. */
  manageRoute?: RouteLocationRaw;
}>();

const { t } = useI18n();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-1 px-4 py-12 text-center [grid-row:2/-1]"
    :style="{ gridColumn }"
  >
    <span class="text-2xl font-bold text-balance text-on-ghost">
      {{ name }}
    </span>
    <span class="text-sm text-on-ghost-muted">{{ detail }}</span>
    <BaseButton
      v-if="manageRoute"
      class="mt-4"
      surface
      @click="$router.push(manageRoute)"
    >
      {{ t('schedule.actions.edit_days_off') }}
    </BaseButton>
  </div>
</template>
