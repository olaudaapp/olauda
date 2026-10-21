<script setup lang="ts">
import { useGroups } from '@/modules/groups/composables/useGroups';
import { ref, computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ImagePlus } from '@lucide/vue';
import GroupAvatarMenu from './GroupAvatarMenu.vue';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';
import GroupTypeRadioGroup from './GroupTypeRadioGroup.vue';
import type { GroupAvatarUpload } from '@/api/files';
import { apiErrorMessage } from '@/api/errors';
import {
  GROUP_NAME_MAX_LENGTH,
  type GroupType,
  type HolidayRegion,
} from '@/modules/groups/types';

const { t } = useI18n();

defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
}>();

const router = useRouter();
const { createGroup } = useGroups();

const groupNameInputRef = ref<HTMLInputElement | null>(null);

const groupName = ref('');
const groupType = ref<GroupType>('regular');
const daltonEnabled = ref(false);
const holidayRegion = ref<HolidayRegion | null>(null);
const submitting = ref(false);
const errorMsg = ref('');

const savingAvatar = ref(false);
const isMenuOpen = ref(false);
// Uploaded right away, and claimed by the group once it is created.
const avatar = ref<GroupAvatarUpload | null>(null);
const avatarUrl = computed(() => avatar.value?.url ?? null);

const { handlers: menuTrigger } = useMenuTrigger(isMenuOpen, () => {
  isMenuOpen.value = !isMenuOpen.value;
});

function keepAvatar(upload: GroupAvatarUpload) {
  avatar.value = upload;
}

const isValid = computed(() => {
  return groupName.value.trim().length > 0;
});

function clearError() {
  errorMsg.value = '';
}

onMounted(() => {
  setTimeout(() => {
    groupNameInputRef.value?.focus();
  }, 100);
});

async function submit() {
  if (!isValid.value || submitting.value) return;

  submitting.value = true;
  errorMsg.value = '';

  try {
    const res = await createGroup(
      groupName.value.trim(),
      avatar.value?.id,
      groupType.value,
      daltonEnabled.value,
      holidayRegion.value,
    );

    if (res.ok) {
      emit('cancel');
      await router.push({
        name: 'group-dashboard',
        params: { groupId: res.groupId },
      });
    } else {
      errorMsg.value = res.error;
    }
  } catch (err: unknown) {
    errorMsg.value = apiErrorMessage(err, t('groups.errors.create'));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
    :loading="submitting"
    :error="errorMsg"
    :cancel="undefined"
    @cancel="$emit('cancel')"
  >
    <template #title>{{ t('groups.create.title') }}</template>

    <template #content>
      <div class="flex flex-col items-center gap-4">
        <!-- BaseAvatar Preview Circle -->
        <div class="relative flex-shrink-0">
          <BaseAvatar
            v-if="avatarUrl"
            :picture="avatarUrl"
            :size="24"
          ></BaseAvatar
          ><span
            v-if="avatarUrl"
            class="absolute inset-0 hover:bg-[#8886] rounded-full z-10000 cursor-pointer touch-target transition-hover"
            v-on="menuTrigger"
          ></span>

          <div
            v-if="!avatarUrl"
            class="w-24 h-24 relative rounded-full flex items-center justify-center cursor-pointer group bg-surface hover:bg-surface-highlight transition-colors overflow-hidden touch-target"
            v-on="menuTrigger"
          >
            <ImagePlus
              class="text-on-ghost-muted group-hover:text-on-ghost transition-colors"
              :size="32"
            />

            <div
              v-if="savingAvatar"
              class="absolute inset-0 bg-zinc-950/70 flex items-center justify-center z-20"
            >
              <BaseSpinner />
            </div>
          </div>

          <GroupAvatarMenu
            v-model:busy="savingAvatar"
            :open="isMenuOpen"
            :has-picture="!!avatarUrl"
            :save="keepAvatar"
            class="left-1/2 -translate-x-1/2 mt-2 z-30 min-w-45"
            @close="isMenuOpen = false"
            @remove="avatar = null"
          />
        </div>
        <span class="text-xs text-on-ghost-muted">{{
          t('groups.fields.picture.description')
        }}</span>
      </div>

      <BaseFormGroup id="group-name">
        <BaseLabel for="group-name">{{
          t('groups.fields.name.label')
        }}</BaseLabel>
        <BaseInput
          id="group-name"
          ref="groupNameInputRef"
          v-model="groupName"
          :maxlength="GROUP_NAME_MAX_LENGTH"
          :placeholder="t('groups.fields.name.placeholder')"
          type="text"
          autocomplete="off"
          @input="clearError"
        />
      </BaseFormGroup>

      <GroupTypeRadioGroup v-model="groupType" />

      <GroupHolidayRegionPicker
        v-model="holidayRegion"
        :disabled="submitting"
      />

      <BaseFormGroup id="group-dalton">
        <BaseLabel for="group-dalton">{{
          t('groups.create.settings')
        }}</BaseLabel>
        <div class="flex items-center justify-between">
          <label class="text-sm font-medium" for="group-dalton">{{
            t('groups.create.dalton')
          }}</label>
          <BaseToggle
            id="group-dalton"
            v-model="daltonEnabled"
            :disabled="submitting"
          />
        </div>
      </BaseFormGroup>
    </template>

    <template #action-text> {{ t('common.actions.create') }} </template>
  </BaseModal>
</template>
