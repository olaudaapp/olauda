<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    on?: 'action' | 'ghost' | 'input' | 'danger' | 'success';
    color?: string;
    size?: string;
  }>(),
  {
    on: 'ghost',
    size: '16px',
  },
);

const SPOKE_COUNT = 8;

const COLOR_ON = {
  action: 'var(--color-on-action)',
  danger: 'var(--color-on-danger)',
  success: 'var(--color-on-success)',
  ghost: 'var(--color-on-ghost-muted)',
  input: 'var(--color-on-ghost)',
} as const;

const spinnerStyle = computed(() => ({
  '--spinner-size': `${parseFloat(props.size)}px`,
  '--spoke-count': SPOKE_COUNT,
  color: props.color || COLOR_ON[props.on],
}));
</script>

<template>
  <span
    class="spinner"
    role="status"
    aria-live="polite"
    :aria-label="t('common.states.loading')"
    :style="spinnerStyle"
  >
    <span
      v-for="spoke in SPOKE_COUNT"
      :key="spoke"
      class="spinner-spoke"
      :style="{ '--spoke': spoke }"
    ></span>
  </span>
</template>

<style scoped>
/* The spokes of UIActivityIndicatorView: each fades on the same cycle, offset
   by its place in the ring, so the bright spoke sweeps clockwise. index.html
   draws the same one before the app loads. */
.spinner {
  --spin-duration: 800ms;
  position: relative;
  display: inline-block;
  flex-shrink: 0;
  width: var(--spinner-size);
  height: var(--spinner-size);
}

.spinner-spoke {
  --turn: calc(var(--spoke) / var(--spoke-count));
  position: absolute;
  inset: 0;
  rotate: calc(var(--turn) * 1turn);
  /* Its place in the sweep, for when reduced motion keeps it still. */
  opacity: calc(0.2 + 0.8 * var(--turn));
  animation: spinner-spoke-fade var(--spin-duration) linear infinite;
  animation-delay: calc((var(--turn) - 1) * var(--spin-duration));
}

.spinner-spoke::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  width: 10%;
  height: 30%;
  translate: -50% 0;
  border-radius: var(--radius-full);
  background: currentColor;
}

@keyframes spinner-spoke-fade {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.2;
  }
}
</style>
