<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { DividerTone } from '@/modules/schedule/utils/deadlines';

const props = withDefaults(
  defineProps<{
    gridColumn: number;
    gridRow: number;
    label: string;
    /** Where now is, so it carries on from the now marker's label. */
    isNow?: boolean;
    /** Lets the user switch between remaining time and duration inline. */
    toggleable?: boolean;
    tone?: DividerTone;
    /** Makes the divider open a destination (such as a deadline's task). */
    to?: RouteLocationRaw;
  }>(),
  {
    tone: 'default',
  },
);

const emit = defineEmits<{
  (e: 'toggle'): void;
}>();

const { t } = useI18n();
const isToggleButton = computed(() => !props.to && props.toggleable);

const textClass = computed(() => {
  if (props.tone === 'success') {
    return props.isNow ? 'text-success font-medium' : 'text-success';
  }
  if (props.tone === 'danger') return 'text-danger font-medium';
  return props.isNow ? 'text-accent font-medium' : 'text-on-ghost-muted';
});

const lineClass = computed(() => {
  if (props.tone === 'success') return 'bg-success';
  if (props.tone === 'danger') return 'bg-danger';
  return props.isNow ? 'bg-accent' : 'bg-ghost-border';
});
</script>

<template>
  <component
    :is="to ? RouterLink : isToggleButton ? 'button' : 'div'"
    :to="to"
    :type="isToggleButton ? 'button' : undefined"
    :aria-label="
      isToggleButton
        ? `${label}, ${t('schedule.actions.toggle_time_display')}`
        : undefined
    "
    :title="to ? label : undefined"
    class="group/divider flex min-w-0 items-center gap-2 text-xs whitespace-nowrap tabular-nums transition-colors duration-300"
    :class="[
      textClass,
      (to || isToggleButton) && 'rounded-md py-1 -my-1 cursor-pointer',
    ]"
    :style="{ gridColumn, gridRow }"
    @click="isToggleButton && emit('toggle')"
  >
    <!-- With now on it, the line is the now marker's, which fades out around text. -->
    <span
      class="flex-1 min-w-3"
      :class="[
        lineClass,
        isNow
          ? 'h-0.5 mask-[linear-gradient(to_right,black_calc(100%-1.25rem),transparent)]'
          : 'h-px',
      ]"
    />
    <span
      class="min-w-0 truncate"
      :class="to && '[@media(hover:hover)]:group-hover/divider:underline'"
    >
      {{ label }}
    </span>
    <span
      class="flex-1 min-w-3"
      :class="[
        lineClass,
        isNow
          ? 'h-0.5 mask-[linear-gradient(to_left,black_calc(100%-1.25rem),transparent)]'
          : 'h-px',
      ]"
    />
  </component>
</template>
