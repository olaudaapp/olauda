<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DaltonTime } from '@/modules/schedule/utils/daltonTime';
import { X } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    show: boolean;
    time: DaltonTime | null;
    /** Off for a page shown again, which should not replay its entrance. */
    entrance?: boolean;
  }>(),
  { entrance: true },
);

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
  <Transition name="banner-reveal">
    <div v-if="show" class="banner-reveal" role="status">
      <div class="min-h-0">
        <section
          class="rounded-2xl bg-surface border border-ghost-border p-2"
          :class="{ 'animate-enter': entrance }"
        >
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
                :icon="X"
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
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* Opens from zero like BaseNotice, so the list below eases down. */
.banner-reveal {
  display: grid;
  grid-template-rows: 1fr;
}

.banner-reveal-enter-active,
.banner-reveal-leave-active {
  transition:
    grid-template-rows 500ms var(--ease-settle),
    margin 500ms var(--ease-settle),
    opacity 150ms linear;
}

.banner-reveal-enter-from,
.banner-reveal-leave-to {
  grid-template-rows: 0fr;
  margin-block: 0;
}

.banner-reveal-leave-to {
  opacity: 0;
}
</style>
