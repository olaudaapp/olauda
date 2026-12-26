<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { refDebounced } from '@vueuse/core';
import { useMutation } from '@tanstack/vue-query';
import { UsersRound } from '@lucide/vue';
import { uploadGroupAvatar, type AvatarUpload } from '@/api/files';
import { apiErrorMessage } from '@/api/errors';
import { haptic } from '@/common/utils/haptics';
import { prefersReducedMotion, SETTLE_EASING } from '@/common/utils/motion';
import { useDetectedHolidayRegion } from '@/modules/groups/composables/useDetectedHolidayRegion';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { groupScheduleSetupRoute } from '@/modules/groups/utils/routes';
import {
  GROUP_NAME_MAX_LENGTH,
  type GroupType,
  type HolidayRegion,
} from '@/modules/groups/types';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';
import GroupTypeRadioGroup from './GroupTypeRadioGroup.vue';

type CreationStep = 'profile' | 'school';

const STEP_TIMING = { duration: 350, easing: SETTLE_EASING };
/** Keeps a taller step off the buttons as the dialog grows, and nothing else. */
const CLIP_BELOW = 'inset(-100vh -100vw 0)';
const SHOWN_STEP_CLASS =
  'transition-[opacity,translate] delay-75 duration-300 ease-(--ease-settle) motion-reduce:transition-none';
/**
 * Gone before the other step fades in. Out of the flow, so it neither takes up
 * room nor makes the dialog scroll.
 */
const AWAY_STEP_CLASS =
  'absolute inset-0 overflow-y-clip opacity-0 transition-[opacity,translate] duration-100 ease-out motion-reduce:transition-none';

/** The picture's color comes from the name, so it waits for a pause in typing. */
const AVATAR_NAME_DELAY_MS = 300;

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

const step = ref<CreationStep>('profile');

const groupNameInput = ref('');
const groupName = computed(() => groupNameInput.value.trim());
const avatarName = refDebounced(groupName, AVATAR_NAME_DELAY_MS);
const groupType = ref<GroupType>('regular');
const daltonEnabled = ref(false);
const daltonHintId = useId();
const holidayRegion = ref<HolidayRegion | null>(null);

const submitting = ref(false);
const errorMsg = ref('');

// Uploaded right away, and claimed by the group once it is created.
const avatar = ref<AvatarUpload | null>(null);
const avatarUrl = computed(() => avatar.value?.url ?? null);

const modalOpen = computed(() => props.open);
const {
  autoDetected: regionAutoDetected,
  markEdited: markRegionEdited,
  reset: resetRegionDetection,
} = useDetectedHolidayRegion(holidayRegion, modalOpen);

const avatarUpload = useMutation({
  mutationFn: (image: Blob) => uploadGroupAvatar(image),
});

async function uploadAvatar(image: Blob) {
  avatar.value = await avatarUpload.mutateAsync(image);
}

function removeAvatar() {
  avatar.value = null;
}

function updateHolidayRegion(value: HolidayRegion | null) {
  holidayRegion.value = value;
  markRegionEdited();
}

const isNameValid = computed(() => groupName.value.length > 0);

function clearError() {
  errorMsg.value = '';
}

function focusNameInput() {
  setTimeout(() => {
    groupNameInputRef.value?.focus?.();
  }, 100);
}

function resetFlow() {
  step.value = 'profile';
  groupNameInput.value = '';
  groupType.value = 'regular';
  daltonEnabled.value = false;
  holidayRegion.value = null;
  avatar.value = null;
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

const stepsEl = useTemplateRef<HTMLElement>('stepsEl');
const pickerEl = useTemplateRef<HTMLElement>('pickerEl');
const titleAvatarEl = useTemplateRef<HTMLElement>('titleAvatarEl');

const shownAvatarEl = () =>
  step.value === 'profile' ? pickerEl.value : titleAvatarEl.value;

/**
 * Carries the group over to the next step: its picture shrinks into the title
 * and grows back out of it, while the dialog takes the step's height.
 */
async function animateToStep(next: CreationStep) {
  const steps = stepsEl.value;
  const previousHeight = steps?.offsetHeight;
  const previousAvatar = shownAvatarEl()?.getBoundingClientRect();
  step.value = next;
  await nextTick();

  steps?.animate(
    [
      { height: `${previousHeight}px`, clipPath: CLIP_BELOW },
      { height: `${steps.offsetHeight}px`, clipPath: CLIP_BELOW },
    ],
    STEP_TIMING,
  );

  const avatarEl = shownAvatarEl();
  if (!avatarEl || !previousAvatar) return;
  const { left, top, width } = avatarEl.getBoundingClientRect();
  avatarEl.animate(
    {
      translate: [
        `${previousAvatar.left - left}px ${previousAvatar.top - top}px`,
        '0px 0px',
      ],
      scale: [previousAvatar.width / width, 1],
    },
    STEP_TIMING,
  );
}

function goToStep(next: CreationStep) {
  clearError();
  if (prefersReducedMotion()) step.value = next;
  else void animateToStep(next);
}

function goBack() {
  if (!submitting.value) goToStep('profile');
}

async function handleSubmit() {
  if (!isNameValid.value || submitting.value) return;

  if (step.value === 'profile') {
    goToStep('school');
    return;
  }

  submitting.value = true;
  clearError();

  try {
    const res = await createGroup(
      groupName.value,
      avatar.value?.id,
      groupType.value,
      daltonEnabled.value,
      holidayRegion.value,
    );

    if (res.ok) {
      haptic('success');
      emit('cancel');
      // The schedule is set up on pages of its own.
      await router.push(
        groupScheduleSetupRoute(res.groupId, { created: true }),
      );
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
    :submit="handleSubmit"
    :loading="submitting"
    :error="errorMsg"
    :requirement="isNameValid"
    :cancel="step === 'school' ? goBack : undefined"
    @cancel="emit('cancel')"
  >
    <template #title>
      <span class="flex min-w-0 items-center gap-2.5" aria-live="polite">
        <template v-if="step === 'profile'">
          {{ t('groups.create.title') }}
        </template>
        <template v-else>
          <span ref="titleAvatarEl" class="origin-top-left">
            <BaseAvatar :name="groupName" :picture="avatarUrl" :size="7" />
          </span>
          <span class="min-w-0 truncate">{{ groupName }}</span>
        </template>
      </span>
    </template>

    <template #content>
      <!-- Both steps stay mounted, so each keeps its state and slides out and
           in on its own side. Only the one on screen takes up room. -->
      <div ref="stepsEl" class="relative pb-2">
        <div
          class="flex flex-col gap-6"
          :class="
            step === 'profile'
              ? SHOWN_STEP_CLASS
              : [AWAY_STEP_CLASS, '-translate-x-6']
          "
          :inert="step !== 'profile'"
        >
          <div class="flex items-center gap-5 md:gap-6">
            <div ref="pickerEl" class="origin-top-left">
              <BaseAvatarPicker
                :name="avatarName"
                :picture="avatarUrl"
                :label="t('groups.actions.change_picture')"
                :menu-title="t('groups.fields.picture.label')"
                :save="uploadAvatar"
                :remove="removeAvatar"
              >
                <template #placeholder>
                  <UsersRound :size="40" :stroke-width="1.5" aria-hidden />
                </template>
              </BaseAvatarPicker>
            </div>
            <BaseFormGroup id="group-name" class="min-w-0">
              <BaseLabel for="group-name">{{
                t('groups.fields.name.label')
              }}</BaseLabel>
              <BaseInput
                id="group-name"
                ref="groupNameInputRef"
                v-model="groupNameInput"
                required
                :maxlength="GROUP_NAME_MAX_LENGTH"
                :placeholder="t('groups.fields.name.placeholder')"
                autocomplete="off"
                @input="clearError"
              />
            </BaseFormGroup>
          </div>

          <GroupTypeRadioGroup v-model="groupType" />
        </div>

        <div
          class="flex flex-col gap-6"
          :class="
            step === 'school'
              ? SHOWN_STEP_CLASS
              : [AWAY_STEP_CLASS, 'translate-x-6']
          "
          :inert="step !== 'school'"
        >
          <div class="flex flex-col gap-2">
            <div class="flex flex-col gap-4 *:min-w-0 sm:flex-row sm:gap-3">
              <GroupHolidayRegionPicker
                :model-value="holidayRegion"
                :disabled="submitting"
                @update:model-value="updateHolidayRegion"
              />
            </div>
            <p class="m-0 text-sm text-on-ghost-muted">
              {{ t('groups.create.region_step.description') }}
              <template v-if="regionAutoDetected">
                {{ t('groups.create.region_step.detected') }}
              </template>
            </p>
          </div>

          <div class="flex flex-col">
            <BaseSwitchRow
              v-model="daltonEnabled"
              :label="t('groups.create.dalton')"
              :disabled="submitting"
              :aria-describedby="daltonHintId"
            />
            <p :id="daltonHintId" class="m-0 text-sm text-on-ghost-muted">
              {{ t('groups.settings.dalton.description') }}
            </p>
          </div>
        </div>
      </div>
    </template>

    <template #cancel-text>
      {{
        step === 'profile'
          ? t('common.actions.cancel')
          : t('common.actions.back')
      }}
    </template>
    <template #action-text>
      {{
        step === 'profile'
          ? t('common.actions.continue')
          : t('common.actions.create')
      }}
    </template>
  </BaseModal>
</template>
