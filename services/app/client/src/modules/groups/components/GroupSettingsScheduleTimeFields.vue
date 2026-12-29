<script setup lang="ts">
import type { ScheduleTimeField } from '@/modules/groups/composables/useScheduleTimeFields';

/** A day's settings side by side, each with a stepper while they are edited. */
defineProps<{
  fields: readonly ScheduleTimeField[];
  editable: boolean;
}>();
</script>

<template>
  <div class="@container">
    <dl
      class="flex max-w-form flex-col gap-x-8 gap-y-4 @lg:flex-row @lg:justify-between"
    >
      <div
        v-for="{ label, value, stepper, set } in fields"
        :key="label"
        class="flex flex-col"
      >
        <dt class="type-secondary">{{ label }}</dt>
        <dd
          class="flex h-8.5 items-center justify-between gap-2 text-lg font-semibold whitespace-nowrap text-on-ghost tabular-nums"
        >
          <BaseNumericText
            :value="value"
            :aria-live="editable ? 'polite' : undefined"
          />
          <BaseInlineReveal :show="editable">
            <BaseStepper
              v-bind="stepper"
              :aria-label="label"
              @update:model-value="set"
            />
          </BaseInlineReveal>
        </dd>
      </div>
    </dl>
  </div>
</template>
