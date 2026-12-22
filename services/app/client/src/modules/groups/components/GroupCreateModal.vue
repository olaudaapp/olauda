<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ImagePlus, MapPin } from '@lucide/vue';
import type { GroupAvatarUpload } from '@/api/files';
import type { ImportedScheduleDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { haptic } from '@/common/utils/haptics';
import { useDetectedHolidayRegion } from '@/modules/groups/composables/useDetectedHolidayRegion';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { groupScheduleSettingsRoute } from '@/modules/groups/utils/routes';
import {
  GROUP_NAME_MAX_LENGTH,
  type GroupType,
  type HolidayRegion,
} from '@/modules/groups/types';
import GroupAvatarMenu from './GroupAvatarMenu.vue';
import GroupCreateSchedulePreview from './GroupCreateSchedulePreview.vue';
import GroupCreateScheduleStep from './GroupCreateScheduleStep.vue';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';
import GroupTypeRadioGroup from './GroupTypeRadioGroup.vue';

type CreationStep = 1 | 2 | 3;

const TOTAL_STEPS = 3;

const { t } = useI18n();

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
}>();

const router = useRouter();
const { createGroup } = useGroups();

const groupNameInputRef = ref<{ focus?: () => void } | null>(null);

const step = ref<CreationStep>(1);
const stepDirection = ref<'forward' | 'backward'>('forward');

const groupName = ref('');
const groupType = ref<GroupType>('regular');
const daltonEnabled = ref(false);
const holidayRegion = ref<HolidayRegion | null>(null);
const createdGroupId = ref<string | null>(null);
const savedSchedule = shallowRef<ImportedScheduleDto | null>(null);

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

const modalOpen = computed(() => props.open);
const {
  autoDetected: regionAutoDetected,
  markEdited: markRegionEdited,
  reset: resetRegionDetection,
} = useDetectedHolidayRegion(holidayRegion, modalOpen);

function keepAvatar(upload: GroupAvatarUpload) {
  avatar.value = upload;
}

function updateHolidayRegion(value: HolidayRegion | null) {
  holidayRegion.value = value;
  markRegionEdited();
}

const isNameValid = computed(() => groupName.value.trim().length > 0);

const stepTitle = computed(() => {
  if (step.value === 1) return t('groups.create.title');
  if (step.value === 2) return t('groups.create.region_step.title');
  if (savedSchedule.value)
    return t('groups.create.schedule_step.summary.title');
  return t('groups.create.schedule_step.title');
});

const primaryActionText = computed(() =>
  step.value === 1 ? t('common.actions.continue') : t('common.actions.create'),
);

function clearError() {
  errorMsg.value = '';
}

function focusNameInput() {
  setTimeout(() => {
    groupNameInputRef.value?.focus?.();
  }, 100);
}

function resetFlow() {
  step.value = 1;
  stepDirection.value = 'forward';
  groupName.value = '';
  groupType.value = 'regular';
  daltonEnabled.value = false;
  holidayRegion.value = null;
  createdGroupId.value = null;
  savedSchedule.value = null;
  avatar.value = null;
  isMenuOpen.value = false;
  submitting.value = false;
  errorMsg.value = '';
  resetRegionDetection();
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    resetFlow();
    void nextTick(focusNameInput);
  },
  { immediate: true },
);

function goToStep(next: CreationStep) {
  stepDirection.value = next >= step.value ? 'forward' : 'backward';
  errorMsg.value = '';
  step.value = next;
}

function goBack() {
  if (step.value === 2 && !submitting.value) {
    goToStep(1);
  }
}

async function handleSubmit() {
  if (step.value === 1) {
    if (!isNameValid.value) return;
    goToStep(2);
    return;
  }

  if (step.value !== 2 || !isNameValid.value || submitting.value) return;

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
      haptic('success');
      createdGroupId.value = res.groupId;
      goToStep(3);
    } else {
      errorMsg.value = res.error;
    }
  } catch (err: unknown) {
    errorMsg.value = apiErrorMessage(err, t('groups.errors.create'));
  } finally {
    submitting.value = false;
  }
}

async function openCreatedGroup() {
  const id = createdGroupId.value;
  emit('cancel');
  if (id) {
    await router.push({
      name: 'group-home',
      params: { groupId: id },
    });
  }
}

async function openCreatedGroupSettings(tab: 'schedule' | 'subjects') {
  const id = createdGroupId.value;
  emit('cancel');
  if (id) {
    await router.push(
      tab === 'schedule'
        ? groupScheduleSettingsRoute(id, 'lessons')
        : { name: 'group-admin', params: { groupId: id, tab } },
    );
  }
}

function handleDismiss() {
  if (createdGroupId.value) {
    void openCreatedGroup();
    return;
  }
  emit('cancel');
}
</script>

<template>
  <BaseModal
    :open="open"
    :class="{
      'max-w-7xl! max-h-[min(56rem,calc(100dvh-2rem))]!': savedSchedule,
    }"
    :submit="step < 3 ? handleSubmit : undefined"
    :loading="submitting"
    :error="errorMsg"
    :requirement="step === 1 ? isNameValid : !submitting"
    :cancel="step === 1 ? handleDismiss : undefined"
    @cancel="handleDismiss"
  >
    <template #title>
      <span aria-live="polite">{{ stepTitle }}</span>
    </template>

    <template #content>
      <div
        v-if="!savedSchedule"
        class="flex items-center gap-1.5 mb-2"
        role="progressbar"
        :aria-valuenow="step"
        aria-valuemin="1"
        :aria-valuemax="TOTAL_STEPS"
        :aria-label="
          t('groups.create.progress', { current: step, total: TOTAL_STEPS })
        "
      >
        <span
          v-for="index in TOTAL_STEPS"
          :key="index"
          class="h-1 flex-1 rounded-full transition-colors duration-300 ease-out"
          :class="index <= step ? 'bg-action' : 'bg-ghost-border'"
        />
      </div>

      <Transition
        :name="
          stepDirection === 'forward' ? 'create-step-next' : 'create-step-prev'
        "
        mode="out-in"
      >
        <!-- Step 1: Identity & Group Type -->
        <div v-if="step === 1" key="step-1" class="flex flex-col gap-5">
          <div class="flex flex-col items-center gap-2.5 pt-1">
            <div class="relative flex-shrink-0">
              <BaseAvatar
                v-if="avatarUrl"
                :picture="avatarUrl"
                :size="24"
              ></BaseAvatar>
              <span
                v-if="avatarUrl"
                class="absolute inset-0 hover:bg-[#8886] rounded-full z-10 cursor-pointer touch-target transition-hover"
                v-on="menuTrigger"
              ></span>

              <div
                v-if="!avatarUrl"
                class="w-24 h-24 relative rounded-full flex items-center justify-center cursor-pointer group bg-surface hover:bg-surface-highlight transition-colors overflow-hidden touch-target"
                v-on="menuTrigger"
              >
                <ImagePlus
                  class="text-on-ghost-muted group-hover:text-on-ghost transition-colors"
                  :size="30"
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
            <BaseLabel for="group-name" required>{{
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
        </div>

        <!-- Step 2: Location (auto-detected) & Options -->
        <div v-else-if="step === 2" key="step-2" class="flex flex-col gap-5">
          <div class="flex flex-col gap-3">
            <p class="m-0 text-sm text-on-ghost-muted leading-relaxed">
              {{ t('groups.create.region_step.description') }}
            </p>

            <GroupHolidayRegionPicker
              :model-value="holidayRegion"
              :disabled="submitting"
              @update:model-value="updateHolidayRegion"
            />

            <p
              v-if="regionAutoDetected"
              class="m-0 flex items-center gap-1.5 text-xs text-on-ghost-muted"
            >
              <MapPin
                :size="13"
                class="shrink-0 text-action"
                aria-hidden="true"
              />
              <span>{{ t('groups.create.region_step.detected') }}</span>
            </p>
          </div>

          <div
            class="flex items-start justify-between gap-4 rounded-2xl border border-ghost-border bg-surface p-4"
          >
            <div class="flex flex-col gap-0.5 min-w-0">
              <label
                class="text-sm font-semibold text-on-ghost cursor-pointer"
                for="group-dalton"
              >
                {{ t('groups.create.dalton') }}
              </label>
              <span class="text-xs text-on-ghost-muted leading-snug">
                {{ t('groups.settings.dalton.description') }}
              </span>
            </div>
            <BaseToggle
              id="group-dalton"
              v-model="daltonEnabled"
              :disabled="submitting"
              class="shrink-0 mt-0.5"
            />
          </div>
        </div>

        <!-- Step 3: Optional Schedule Setup -->
        <div v-else-if="createdGroupId" key="step-3">
          <GroupCreateSchedulePreview
            v-if="savedSchedule"
            :schedule="savedSchedule"
            @open-group="openCreatedGroup"
            @open-settings="openCreatedGroupSettings"
          />
          <GroupCreateScheduleStep
            v-else
            :group-id="createdGroupId"
            @saved="savedSchedule = $event"
            @open-group="openCreatedGroup"
            @open-editor="openCreatedGroupSettings('schedule')"
          />
        </div>
      </Transition>
    </template>

    <template v-if="step === 2" #secondary-action>
      <BaseButton
        type="button"
        surface
        variant="ghost"
        form
        class="md:mr-auto"
        :disabled="submitting"
        @click="goBack"
      >
        {{ t('common.actions.back') }}
      </BaseButton>
    </template>

    <template #action-text>{{ primaryActionText }}</template>
  </BaseModal>
</template>

<style scoped>
.create-step-next-enter-active,
.create-step-next-leave-active,
.create-step-prev-enter-active,
.create-step-prev-leave-active {
  transition:
    opacity 180ms ease-out,
    transform 220ms var(--ease-settle, cubic-bezier(0.22, 1, 0.36, 1));
}

.create-step-next-enter-from {
  opacity: 0;
  transform: translateX(16px);
}

.create-step-next-leave-to {
  opacity: 0;
  transform: translateX(-12px);
}

.create-step-prev-enter-from {
  opacity: 0;
  transform: translateX(-16px);
}

.create-step-prev-leave-to {
  opacity: 0;
  transform: translateX(12px);
}

@media (prefers-reduced-motion: reduce) {
  .create-step-next-enter-from,
  .create-step-next-leave-to,
  .create-step-prev-enter-from,
  .create-step-prev-leave-to {
    transform: none;
  }
}
</style>
