<script setup lang="ts">
withDefaults(
  defineProps<{ tone?: 'neutral' | 'action' | 'danger'; size?: 'xs' | 'sm' }>(),
  { tone: 'neutral', size: 'xs' },
);

const TONES = {
  neutral: 'bg-ghost-border text-on-ghost',
  action: 'bg-action text-on-action',
  danger: 'bg-danger text-on-danger',
} as const;
</script>

<!-- A count or one word that stands out beside a name. -->
<template>
  <span
    class="shrink-0 rounded-full px-2 font-semibold tabular-nums"
    :class="[TONES[tone], size === 'xs' ? 'text-xs/5' : 'text-sm']"
  >
    <slot></slot>
  </span>
</template>
