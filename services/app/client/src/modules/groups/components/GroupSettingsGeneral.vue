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
import {
  holidayAreasQuery,
  holidayCountriesQuery,
} from '@/modules/groups/utils/holidayRegionQueries';
import { holidayRegionName } from '@/modules/groups/utils/holidayRegions';
import { localizedName } from '@/common/utils/localizedName';
import GroupDeleteModal from './GroupDeleteModal.vue';
import { Globe, GraduationCap } from '@lucide/vue';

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
  <div class="flex w-full max-w-200 flex-col gap-8 mx-auto">
    <div
      v-if="!canEditConfiguration"
      class="text-center text-base text-on-ghost-muted"
    >
      <p class="m-0">{{ t('groups.settings.no_permission') }}</p>
    </div>

    <div class="flex flex-col max-md:-mx-6">
      <BaseList
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'general', subTab: 'type' },
        }"
      >
        <template #icon>
          <GraduationCap :size="20" :stroke-width="1.8" />
        </template>
        <template #label>{{ t('groups.settings.type.title') }}</template>
        <template #value>{{
          t(`groups.settings.type.options.${activeGroupType}.value`)
        }}</template>
      </BaseList>

      <BaseList
        :separator="false"
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'general', subTab: 'region' },
        }"
      >
        <template #icon>
          <Globe :size="20" :stroke-width="1.8" />
        </template>
        <template #label>{{ t('groups.settings.region.title') }}</template>
        <template #value>{{ regionName }}</template>
      </BaseList>
    </div>

    <section class="flex flex-col">
      <h3 class="mb-2">{{ t('account.ai_processing.title') }}</h3>
      <p class="text-sm/relaxed text-on-ghost-muted mt-0">
        {{ t('groups.settings.ai_processing.description') }}
      </p>
      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :separator="false"
          :checked="usesAiProcessing(groupId)"
          :disabled="!canEditConfiguration || savingAiProcessing"
          @update:checked="void saveAiProcessing($event)"
        >
          <template #label>
            {{ t('account.ai_processing.label') }}
          </template>
        </BaseList>
      </div>
    </section>

    <div v-if="hasOwnerRights">
      <h3 class="text-danger mb-2">
        {{ t('common.danger_zone') }}
      </h3>
      <p class="text-sm/relaxed mt-0">
        {{ t('groups.settings.danger_zone') }}
      </p>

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
    </div>
  </div>
</template>
