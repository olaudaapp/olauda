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

  <div v-else-if="loaded" class="flex w-full max-w-form flex-1 flex-col">
    <GroupAbWeeksField v-if="canEdit" v-model="abWeeks" :school-days="days" />
    <p v-if="!abWeeks" class="mt-2 type-prose">
      {{ t('schedule.ab_weeks.description') }}
    </p>

    <BaseSection
      v-else-if="abWeeks.length && weeks.length"
      :title="t('schedule.ab_weeks.coming.title')"
      class="not-first:mt-8"
      :description="
        canEdit ? t('schedule.ab_weeks.coming.description') : undefined
      "
    >
      <div class="list-bleed">
        <template
          v-for="({ monday, label, holiday }, index) in weeks"
          :key="monday"
        >
          <!-- A week off can be counted or not, so it is neither. -->
          <BaseList
            v-if="holiday"
            :label="label"
            :value="localizedName(holiday.name, locale)"
            readonly
            :separator="index !== weeks.length - 1"
          />
          <BaseList
            v-else
            :label="label"
            select
            :readonly="!canEdit"
            :options="options"
            :model-value="abWeekOf(abWeeks, monday)"
            :separator="index !== weeks.length - 1"
            @update:model-value="(week) => setWeek(monday, week)"
          />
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
    </BaseSection>
  </div>
</template>
