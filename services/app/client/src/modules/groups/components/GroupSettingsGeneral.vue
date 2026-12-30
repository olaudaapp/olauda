<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroupSettingsAccess } from '@/modules/groups/composables/useGroupSettingsAccess';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useSchoolRules } from '@/modules/groups/composables/useSchoolRules';
import {
  holidayAreasQuery,
  holidayCountriesQuery,
} from '@/modules/groups/utils/holidayRegionQueries';
import { holidayRegionName } from '@/modules/groups/utils/holidayRegions';
import { localizedName } from '@/common/utils/localizedName';
import GroupDeleteModal from './GroupDeleteModal.vue';
import GroupSettingsGeneralAbitur from './GroupSettingsGeneralAbitur.vue';
import GroupSettingsGeneralExamLimit from './GroupSettingsGeneralExamLimit.vue';
import GroupSettingsGeneralKeptDays from './GroupSettingsGeneralKeptDays.vue';

const { t, locale } = useI18n();
const {
  activeGroupType,
  activeHolidayRegion,
  checkPermission,
  usesAiProcessing,
} = useGroups();
const { checkAuthStatus } = useSession();
const canEditConfiguration = computed(() =>
  checkPermission('edit_group_configuration'),
);

const { hasOwnerRights } = useGroupSettingsAccess();
const { groupName, savingAiProcessing, saveAiProcessing, deleteGroup } =
  useGroupGeneralSettings();

const router = useRouter();
const groupId = useGroupPageId();

const regionCountry = computed(() => activeHolidayRegion.value?.country);
const countries = useQuery(holidayCountriesQuery());
const areas = useQuery(
  computed(() => ({
    ...holidayAreasQuery(regionCountry.value ?? ''),
    enabled: regionCountry.value !== undefined,
  })),
);

// The row only previews the region, so a failed load shows the country code.
const regionName = computed(() => {
  const region = activeHolidayRegion.value;
  if (!region) return t('groups.settings.region.options.none');
  const name = holidayRegionName(
    region,
    countries.data.value ?? [],
    areas.data.value?.subdivisions ?? [],
  );
  return name ? localizedName(name, locale.value) : region.country;
});

const { hasAbitur, examLimit } = useSchoolRules(activeHolidayRegion);
/** A group that is one stays able to turn it off, wherever it is. */
const offersAbitur = computed(
  () => hasAbitur.value || activeGroupType.value === 'abitur',
);

const deleteModalOpen = ref(false);
const deletingGroup = ref(false);

async function confirmDeleteGroup() {
  deletingGroup.value = true;
  if (!(await deleteGroup())) {
    deletingGroup.value = false;
    return;
  }

  deleteModalOpen.value = false;
  await checkAuthStatus();
  void router.push({ name: 'groups' });
}
</script>

<template>
  <div class="flex w-full flex-col gap-8">
    <div
      v-if="!canEditConfiguration"
      class="text-center text-base text-on-ghost-muted"
    >
      <p>{{ t('groups.settings.no_permission') }}</p>
    </div>

    <div class="list-bleed">
      <BaseList
        :label="t('groups.settings.region.title')"
        :value="regionName"
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'general', subTab: 'region' },
        }"
      />
      <GroupSettingsGeneralAbitur v-if="offersAbitur" separator />
      <GroupSettingsGeneralExamLimit :limit="examLimit(activeGroupType)" />
    </div>

    <GroupSettingsGeneralKeptDays />

    <BaseSection
      :title="t('account.ai_processing.title')"
      :description="t('groups.settings.ai_processing.description')"
    >
      <div class="list-bleed">
        <BaseList
          :label="t('account.ai_processing.label')"
          toggle
          :separator="false"
          :checked="usesAiProcessing(groupId)"
          :disabled="!canEditConfiguration || savingAiProcessing"
          @update:checked="void saveAiProcessing($event)"
        />
      </div>
    </BaseSection>

    <BaseSection
      v-if="hasOwnerRights"
      :title="t('common.danger_zone')"
      :description="t('groups.settings.danger_zone')"
    >
      <BaseButton form variant="danger" @click="deleteModalOpen = true">
        {{ t('groups.actions.delete') }}
      </BaseButton>

      <GroupDeleteModal
        :open="deleteModalOpen"
        :group-name="groupName"
        :loading="deletingGroup"
        @cancel="deleteModalOpen = false"
        @confirm="confirmDeleteGroup"
      />
    </BaseSection>
  </div>
</template>
