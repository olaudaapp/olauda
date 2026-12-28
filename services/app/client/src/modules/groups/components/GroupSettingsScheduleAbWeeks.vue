<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { localizedName } from '@/common/utils/localizedName';
import { useAbWeeksSetting } from '@/modules/groups/composables/useAbWeeksSetting';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchoolWeeks } from '@/modules/schedule/composables/useSchoolWeeks';
import type { AbWeek } from '@/modules/schedule/types';
import {
  AB_WEEKS,
  abWeekOf,
  withAbWeek,
} from '@/modules/schedule/utils/abWeeks';
import GroupAbWeeksField from './GroupAbWeeksField.vue';

const { t, locale } = useI18n();
const { checkPermission } = useGroups();
const canEdit = computed(() => checkPermission('edit_schedule'));
const { days } = useScheduleDisplay();
const { abWeeks, loaded, loadFailed, reload } = useAbWeeksSetting();

const WEEKS_PER_PAGE = 10;
/** About a school year; the holidays after it are not known yet. */
const MAX_WEEKS = 50;
const shownCount = ref(WEEKS_PER_PAGE);
const schoolWeeks = useSchoolWeeks(days, shownCount);
/** The field above says what the first one is, for whoever can change it. */
const weeks = computed(() =>
  canEdit.value ? schoolWeeks.value.slice(1) : schoolWeeks.value,
);

const options = computed(() =>
  AB_WEEKS.map((value) => ({
    value,
    label: t(`schedule.ab_weeks.options.${value}`),
  })),
);

function setWeek(monday: string, week: string) {
  abWeeks.value = withAbWeek(abWeeks.value ?? [], monday, week as AbWeek);
}
</script>

<template>
  <BaseLoadError v-if="loadFailed" @retry="reload">
    {{ t('schedule.errors.load') }}
  </BaseLoadError>

  <div v-else-if="loaded" class="flex w-full max-w-120 flex-1 flex-col">
    <GroupAbWeeksField v-if="canEdit" v-model="abWeeks" :school-days="days" />
    <p v-if="!abWeeks" class="mt-2 mb-0 text-sm/relaxed text-on-ghost-muted">
      {{ t('schedule.ab_weeks.description') }}
    </p>

    <section
      v-else-if="abWeeks.length && weeks.length"
      class="flex flex-col not-first:mt-8"
    >
      <h3 class="mb-2">{{ t('schedule.ab_weeks.coming.title') }}</h3>
      <p v-if="canEdit" class="mt-0 text-sm/relaxed text-on-ghost-muted">
        {{ t('schedule.ab_weeks.coming.description') }}
      </p>
      <div class="flex flex-col -mx-6">
        <template
          v-for="({ monday, label, holiday }, index) in weeks"
          :key="monday"
        >
          <!-- A week off can be counted or not, so it is neither. -->
          <BaseList
            v-if="holiday"
            readonly
            :separator="index !== weeks.length - 1"
          >
            <template #label>{{ label }}</template>
            <template #value>{{
              localizedName(holiday.name, locale)
            }}</template>
          </BaseList>
          <BaseList
            v-else
            select
            :readonly="!canEdit"
            :options="options"
            :model-value="abWeekOf(abWeeks, monday)"
            :title="label"
            :separator="index !== weeks.length - 1"
            @update:model-value="(week) => setWeek(monday, week)"
          >
            <template #label>{{ label }}</template>
          </BaseList>
        </template>
      </div>
      <BaseButton
        v-if="shownCount < MAX_WEEKS"
        surface
        class="mt-4 self-start"
        @click="shownCount += WEEKS_PER_PAGE"
      >
        {{ t('common.actions.load_more') }}
      </BaseButton>
    </section>
  </div>
</template>
