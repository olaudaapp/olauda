<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CloseIcon } from '@/common/icons';
import type { DaltonTime } from '@/modules/schedule/utils/daltonTime';

const props = defineProps<{
  show: boolean;
  time: DaltonTime | null;
}>();

const emit = defineEmits<{ dismiss: []; showTasks: [] }>();

const { t } = useI18n();

// Outlives the Dalton time once it is over, which the leave animation needs.
const shownTime = ref(props.time);
watch(
  () => props.time,
  (time) => {
    if (time) shownTime.value = time;
  },
);

const message = computed(() => {
  const time = shownTime.value;
  if (!time) return '';
  return time.hasStarted
    ? t('tasks.dalton_lesson.description_running', time.minutesLeft)
    : t('tasks.dalton_lesson.description_upcoming', time.minutesLeft);
});
</script>

<template>
  <BaseReveal :show="show" role="status">
    <section class="rounded-2xl bg-ghost-hover p-2">
      <div class="flex justify-between max-md:items-start">
        <div class="flex flex-col min-w-0 grow m-2 mt-1 md:mb-1">
          <h4>{{ t('tasks.dalton_lesson.title') }}</h4>
          <span class="text-base">{{ message }}</span>
        </div>

        <BaseRow>
          <BaseButton
            variant="action"
            size="md"
            class="max-md:hidden"
            @click="emit('showTasks')"
          >
            {{ t('tasks.actions.show_dalton') }}
          </BaseButton>

          <BaseButton
            size="sm"
            :icon="CloseIcon"
            :aria-label="t('common.actions.hide_notice')"
            :title="t('common.actions.hide_notice')"
            @click="emit('dismiss')"
          />
        </BaseRow>
      </div>
      <BaseButton
        variant="action"
        size="sm"
        class="md:hidden"
        @click="emit('showTasks')"
      >
        {{ t('tasks.actions.show_dalton') }}
      </BaseButton>
    </section>
  </BaseReveal>
</template>
