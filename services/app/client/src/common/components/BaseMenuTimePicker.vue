<script setup lang="ts">
import { computed, ref, type Ref } from 'vue';
import { useResizeObserver } from '@vueuse/core';
import { useI18n } from 'vue-i18n';

/**
 * A time of day in a menu, in minutes since midnight: an hour, then its
 * minute. Null while none is picked, which leaves the minutes waiting for an
 * hour.
 */
const model = defineModel<number | null>({ required: true });

const props = withDefaults(defineProps<{ minuteStep?: number }>(), {
  minuteStep: 5,
});

const emit = defineEmits<{
  /** A minute was picked, which completes the time. */
  (e: 'complete'): void;
}>();

const { t } = useI18n();

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const minutes = computed(() =>
  Array.from(
    { length: Math.ceil(60 / props.minuteStep) },
    (_, index) => index * props.minuteStep,
  ),
);

const hour = computed(() =>
  model.value === null ? null : Math.floor(model.value / 60),
);
const minute = computed(() => (model.value === null ? null : model.value % 60));

const twoDigits = (value: number) => String(value).padStart(2, '0');

function pickHour(picked: number) {
  model.value = picked * 60 + (minute.value ?? 0);
}

function pickMinute(picked: number) {
  if (hour.value === null) return;
  model.value = hour.value * 60 + picked;
  emit('complete');
}

const hourColumn = ref<HTMLElement | null>(null);
const minuteColumn = ref<HTMLElement | null>(null);

/*
 * The picked hour and minute sit in the middle of their columns each time
 * these come into view: a submenu on a phone stays mounted while hidden.
 * Only the column scrolls, never the page around the menu.
 */
function centerPickedOnShow(column: Readonly<Ref<HTMLElement | null>>) {
  let shown = false;
  useResizeObserver(column, ([entry]) => {
    const visible = (entry?.contentRect.height ?? 0) > 0;
    const el = column.value;
    const picked = el?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (visible && !shown && el && picked) {
      el.scrollTop =
        picked.offsetTop - (el.clientHeight - picked.offsetHeight) / 2;
    }
    shown = visible;
  });
}

centerPickedOnShow(hourColumn);
centerPickedOnShow(minuteColumn);
</script>

<template>
  <div class="flex gap-1">
    <div
      ref="hourColumn"
      role="group"
      :aria-label="t('common.time.hour')"
      class="relative flex-1 max-h-56 overflow-y-auto scrollbar-hide"
    >
      <BaseMenuButton
        v-for="option in HOURS"
        :key="option"
        type="button"
        is-select
        :active="hour === option"
        @click="pickHour(option)"
      >
        {{ twoDigits(option) }}
      </BaseMenuButton>
    </div>
    <div
      ref="minuteColumn"
      role="group"
      :aria-label="t('common.time.minute')"
      class="relative flex-1 max-h-56 overflow-y-auto scrollbar-hide"
    >
      <BaseMenuButton
        v-for="option in minutes"
        :key="option"
        type="button"
        is-select
        :active="minute === option"
        :disabled="hour === null"
        @click="pickMinute(option)"
      >
        {{ twoDigits(option) }}
      </BaseMenuButton>
    </div>
  </div>
</template>
