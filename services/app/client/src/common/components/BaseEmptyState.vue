<script setup lang="ts">
import { computed, type Component } from 'vue';

const props = defineProps<{
  icon?: Component;
  message?: string;
  primaryAction?: () => void;
  primaryLabel?: string;
  primaryLoading?: boolean;
  secondaryAction?: () => void;
  secondaryLabel?: string;
  fullPage?: boolean;
}>();

const actionButtonClass = computed(() =>
  props.fullPage ? undefined : 'max-md:flex-1 max-md:min-w-fit',
);
</script>

<template>
  <div
    class="w-full pt-8 pb-16 text-center flex flex-col items-center justify-center"
  >
    <component
      :is="icon"
      v-if="icon"
      :size="40"
      class="text-on-ghost-muted mb-4"
    />
    <h3 v-if="$slots.default">
      <slot></slot>
    </h3>
    <p v-if="message" class="mt-1 max-w-96">{{ message }}</p>
    <!-- flex-1 buttons share a line until their labels no longer fit; wrap-reverse
         then stacks the primary action on top, matching the full page layout. -->
    <BaseRow
      v-if="primaryAction || secondaryAction"
      :stack-on-mobile="fullPage"
      justify="center"
      class="w-full mt-6"
      :class="
        fullPage ? 'md:flex-row-reverse' : 'flex-row-reverse flex-wrap-reverse!'
      "
    >
      <BaseButton
        v-if="secondaryAction"
        form
        variant="ghost"
        surface
        :class="actionButtonClass"
        @click="secondaryAction()"
      >
        {{ secondaryLabel }}
      </BaseButton>
      <BaseButton
        v-if="primaryAction"
        form
        variant="action"
        :loading="primaryLoading"
        :class="actionButtonClass"
        @click="primaryAction()"
      >
        {{ primaryLabel }}
      </BaseButton>
    </BaseRow>
  </div>
</template>
