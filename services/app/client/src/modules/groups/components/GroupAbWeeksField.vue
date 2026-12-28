<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSchoolWeeks } from '@/modules/schedule/composables/useSchoolWeeks';
import type { AbWeek, AbWeeks } from '@/modules/schedule/types';
import {
  AB_WEEKS,
  abWeekOf,
  withAbWeek,
} from '@/modules/schedule/utils/abWeeks';

/**
 * Turns A and B weeks on and off, and asks which one it is right now. Nothing
 * is assumed, as it would be wrong for half of all groups.
 */
const abWeeks = defineModel<AbWeeks | null>({ required: true });

const props = defineProps<{ schoolDays: readonly number[] }>();

const { t } = useI18n();

const weeks = useSchoolWeeks(() => props.schoolDays, 1);
const week = computed(() => weeks.value[0]);

/** Turned off by mistake, they come back as they were. */
const lastKnown = shallowRef<AbWeeks>([]);
watch(
  abWeeks,
  (known) => {
    if (known) lastKnown.value = known;
  },
  { immediate: true },
);

const isOn = computed({
  get: () => abWeeks.value !== null,
  set: (on) => (abWeeks.value = on ? lastKnown.value : null),
});

const options = computed(() =>
  AB_WEEKS.map((value) => ({
    value,
    label: t(`schedule.ab_weeks.options.${value}`),
  })),
);

function choose(monday: string, chosen: AbWeek) {
  abWeeks.value = withAbWeek(abWeeks.value ?? [], monday, chosen);
}
</script>

<template>
  <div class="flex flex-col">
    <BaseSwitchRow v-model="isOn" :label="t('schedule.ab_weeks.title')" />
    <template v-if="isOn && week">
      <BaseRadioGroup
        class="mt-2"
        :model-value="abWeekOf(abWeeks, week.monday)"
        :options="options"
        :label="week.label"
        @update:model-value="(chosen) => week && choose(week.monday, chosen)"
      />
      <p
        v-if="!abWeeks?.length"
        class="mt-2 mb-0 text-sm/relaxed text-on-ghost-muted"
      >
        {{ t('schedule.ab_weeks.unknown') }}
      </p>
    </template>
  </div>
</template>
