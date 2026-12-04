<script setup lang="ts">
import { Sparkles } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

defineProps<{
  solution: string | null | undefined;
  canGenerate: boolean;
  generating: boolean;
}>();

defineEmits<{
  (e: 'generate'): void;
}>();

const { t } = useI18n();
</script>

<template>
  <section
    v-if="solution"
    class="flex flex-col gap-2 rounded-xl bg-surface px-4 py-3"
  >
    <div class="flex items-center gap-2 text-on-ghost text-base font-bold">
      <Sparkles :size="18" class="shrink-0 text-accent" />
      <span>{{ t('tasks.solution.title') }}</span>
    </div>

    <div
      class="whitespace-pre-wrap break-words [overflow-wrap:anywhere] select-text text-on-ghost text-base"
    >
      {{ solution }}
    </div>

    <p class="text-xs text-on-ghost-subtle">
      {{ t('tasks.solution.notice') }}
    </p>
  </section>

  <div v-else-if="canGenerate" class="flex">
    <BaseButton
      variant="ghost"
      surface
      :icon="Sparkles"
      :loading="generating"
      :disabled="generating"
      @click="$emit('generate')"
    >
      {{
        generating
          ? t('tasks.solution.generating')
          : t('tasks.actions.generate_solution')
      }}
    </BaseButton>
  </div>
</template>
