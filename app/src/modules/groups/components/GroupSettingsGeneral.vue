<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { useGroupSettingsAccess } from '@/modules/groups/composables/useGroupSettingsAccess';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { isSameHolidayRegion } from '@/modules/groups/utils/holidayRegions';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';
import GroupTypeRadioGroup from './GroupTypeRadioGroup.vue';
import GroupDeleteModal from './GroupDeleteModal.vue';
import type { GroupType, HolidayRegion } from '@/modules/groups/types';

const confirmModal = useConfirmModal();
const { t } = useI18n();
const { activeGroupType, activeHolidayRegion, checkPermission } = useGroups();
const { checkAuthStatus } = useSession();
const canEditConfiguration = computed(() =>
  checkPermission('edit_group_configuration'),
);

const { hasOwnerRights } = useGroupSettingsAccess();
const {
  groupName,
  savingGroupType,
  saveGroupType,
  savingHolidayRegion,
  saveHolidayRegion,
  deleteGroup,
} = useGroupGeneralSettings();

const router = useRouter();

const groupTypeInput = ref<GroupType>(activeGroupType.value);

watch(activeGroupType, (type) => {
  groupTypeInput.value = type;
});

const groupTypeChanged = computed(
  () => groupTypeInput.value !== activeGroupType.value,
);

async function confirmGroupTypeChange() {
  if (!groupTypeChanged.value) return;

  const target = groupTypeInput.value;
  const isConfirmed = await confirmModal.ask({
    title: t('groups.settings.type.confirm_change.title'),
    content: t(`groups.settings.type.confirm_change.description_${target}`),
    submitText: t('common.actions.save'),
  });

  if (!isConfirmed) {
    groupTypeInput.value = activeGroupType.value;
    return;
  }

  const ok = await saveGroupType(target);
  if (!ok) groupTypeInput.value = activeGroupType.value;
}

const holidayRegionInput = ref<HolidayRegion | null>(activeHolidayRegion.value);

watch(activeHolidayRegion, (region) => {
  holidayRegionInput.value = region;
});

const holidayRegionChanged = computed(
  () =>
    !isSameHolidayRegion(holidayRegionInput.value, activeHolidayRegion.value),
);

function resetHolidayRegion() {
  holidayRegionInput.value = activeHolidayRegion.value;
}

async function saveHolidayRegionInput() {
  if (!(await saveHolidayRegion(holidayRegionInput.value))) {
    resetHolidayRegion();
  }
}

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
  <div class="flex flex-col gap-8">
    <div
      v-if="!canEditConfiguration"
      class="text-center text-base text-on-ghost-muted"
    >
      <p class="m-0">{{ t('groups.settings.no_permission') }}</p>
    </div>

    <div>
      <BasePageHeader>{{ t('groups.settings.type.title') }}</BasePageHeader>
      <p class="text-base/relaxed text-on-ghost-muted m-0 mb-4 max-w-160">
        {{ t('groups.settings.type.description') }}
      </p>

      <BaseFormContent class="max-w-120">
        <GroupTypeRadioGroup
          v-model="groupTypeInput"
          :disabled="!canEditConfiguration || savingGroupType"
        />

        <BaseRow
          v-if="canEditConfiguration"
          stack-on-mobile
          justify="end"
          class="w-full mt-2 gap-2"
        >
          <BaseButton
            form
            variant="ghost"
            :disabled="!groupTypeChanged || savingGroupType"
            @click="groupTypeInput = activeGroupType"
          >
            {{ t('common.actions.cancel') }}
          </BaseButton>
          <BaseButton
            form
            variant="action"
            :disabled="!groupTypeChanged || savingGroupType"
            @click="confirmGroupTypeChange"
          >
            {{
              savingGroupType
                ? t('common.states.saving')
                : t('common.actions.save')
            }}
          </BaseButton>
        </BaseRow>
      </BaseFormContent>
    </div>

    <div>
      <BasePageHeader>{{ t('groups.settings.holidays.title') }}</BasePageHeader>
      <p class="text-base/relaxed text-on-ghost-muted m-0 mb-4 max-w-160">
        {{ t('groups.settings.holidays.description') }}
      </p>

      <BaseFormContent class="max-w-120">
        <GroupHolidayRegionPicker
          v-model="holidayRegionInput"
          :disabled="!canEditConfiguration || savingHolidayRegion"
        />

        <BaseRow
          v-if="canEditConfiguration"
          stack-on-mobile
          justify="end"
          class="w-full mt-2 gap-2"
        >
          <BaseButton
            form
            variant="ghost"
            :disabled="!holidayRegionChanged || savingHolidayRegion"
            @click="resetHolidayRegion"
          >
            {{ t('common.actions.cancel') }}
          </BaseButton>
          <BaseButton
            form
            variant="action"
            :disabled="!holidayRegionChanged || savingHolidayRegion"
            @click="saveHolidayRegionInput"
          >
            {{
              savingHolidayRegion
                ? t('common.states.saving')
                : t('common.actions.save')
            }}
          </BaseButton>
        </BaseRow>
      </BaseFormContent>
    </div>

    <div v-if="hasOwnerRights">
      <h3 class="text-danger! mb-2!">
        {{ t('common.danger_zone') }}
      </h3>
      <p class="mt-0!">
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
