<script setup lang="ts">
import { computed } from 'vue';
import { tokenizeRevealText } from '@/modules/tasks/utils/solutionMarkdown';

const props = defineProps<{
  text: string;
  /** Lets each word come into focus as it arrives. */
  streaming: boolean;
}>();

const tokens = computed(() => tokenizeRevealText(props.text));
</script>

<template>
  <template v-if="streaming">
    <template v-for="(token, index) in tokens" :key="index">
      <template v-if="token.whitespace">{{ token.text }}</template>
      <span
        v-else
        :class="token.inline ? 'solution-token-inline' : 'solution-token'"
        >{{ token.text }}</span
      >
    </template>
  </template>
  <template v-else>{{ text }}</template>
</template>

<style scoped>
/* Word-by-word optical crystallization while tokens stream in. */
.solution-token {
  display: inline-block;
  animation:
    solution-token-focus 340ms var(--ease-settle) backwards,
    solution-token-rise 360ms var(--ease-settle) backwards;
}

.solution-token-inline {
  animation: solution-token-focus 340ms var(--ease-settle) backwards;
}

@keyframes solution-token-focus {
  from {
    opacity: 0;
    filter: blur(4px);
  }
  to {
    opacity: 1;
    filter: blur(0);
  }
}

@keyframes solution-token-rise {
  from {
    transform: translateY(3px);
  }
  to {
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .solution-token,
  .solution-token-inline {
    animation: none;
  }
}
</style>
