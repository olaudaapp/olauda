<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { refDebounced } from '@vueuse/core';
import { useMutation } from '@tanstack/vue-query';
import { uploadGroupAvatar, type AvatarUpload } from '@/api/files';
import { apiErrorMessage } from '@/api/errors';
import { GroupIcon } from '@/common/icons';
import { haptic } from '@/common/utils/haptics';
import { prefersReducedMotion, SETTLE_EASING } from '@/common/utils/motion';
import { useDetectedHolidayRegion } from '@/modules/groups/composables/useDetectedHolidayRegion';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useSchoolRules } from '@/modules/groups/composables/useSchoolRules';
import { groupScheduleSetupRoute } from '@/modules/groups/utils/routes';
import {
  GROUP_NAME_MAX_LENGTH,
  type GroupType,
  type HolidayRegion,
} from '@/modules/groups/types';
import GroupCreateSwitch from './GroupCreateSwitch.vue';
import GroupHolidayRegionPicker from './GroupHolidayRegionPicker.vue';

type CreationStep = 'profile' | 'school';

const STEP_TIMING = { duration: 350, easing: SETTLE_EASING };
/** Keeps a taller step off the buttons as the dialog grows, and nothing else. */
const CLIP_BELOW = 'inset(-100vh -100vw 0)';
const SHOWN_STEP_CLASS =
  'transition-[opacity,translate] delay-75 duration-300 ease-settle';
/**
 * Gone before the other step fades in. Out of the flow, so it neither takes up
 * room nor makes the dialog scroll.
 */
const AWAY_STEP_CLASS =
  'absolute inset-0 overflow-y-clip opacity-0 transition-[opacity,translate] duration-100 ease-out';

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
const holidayRegion = ref<HolidayRegion | null>(null);
const wantsAbitur = ref(false);
/** Null until someone decides, so the group goes by the law of its region. */
const chosenExamLimit = ref<boolean | null>(null);
const daltonEnabled = ref(false);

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

const {
  loaded: rulesLoaded,
  hasAbitur,
  lawfulExamLimit,
  examLimit,
} = useSchoolRules(holidayRegion, modalOpen);

/** The region may have changed to one without the Abitur since. */
const groupType = computed<GroupType>(() =>
  wantsAbitur.value && hasAbitur.value ? 'abitur' : 'regular',
);
const limitsExams = computed({
  get: () => chosenExamLimit.value ?? lawfulExamLimit(groupType.value) !== null,
  set: (limits) => {
    chosenExamLimit.value = limits;
  },
});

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
  holidayRegion.value = null;
  wantsAbitur.value = false;
  chosenExamLimit.value = null;
  daltonEnabled.value = false;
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
    const res = await createGroup({
      groupName: groupName.value,
      avatarId: avatar.value?.id,
      holidayRegion: holidayRegion.value,
      groupType: groupType.value,
      limitsExams: chosenExamLimit.value,
      daltonEnabled: daltonEnabled.value,
    });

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
    :cancel-text="
      step === 'profile' ? t('common.actions.cancel') : t('common.actions.back')
    "
    :submit-text="
      step === 'profile'
        ? t('common.actions.continue')
        : t('common.actions.create')
    "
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
          class="flex items-center gap-5 md:gap-6"
          :class="
            step === 'profile'
              ? SHOWN_STEP_CLASS
              : [AWAY_STEP_CLASS, '-translate-x-6']
          "
          :inert="step !== 'profile'"
        >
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
                <GroupIcon :size="40" :stroke-width="1.5" aria-hidden />
              </template>
            </BaseAvatarPicker>
          </div>
          <BaseFormGroup
            id="group-name"
            :label="t('groups.fields.name.label')"
            class="min-w-0"
          >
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

        <div
          class="flex flex-col"
          :class="
            step === 'school'
              ? SHOWN_STEP_CLASS
              : [AWAY_STEP_CLASS, 'translate-x-6']
          "
          :inert="step !== 'school'"
        >
          <div class="flex flex-col gap-2">
            <div class="field-row">
              <GroupHolidayRegionPicker
                :model-value="holidayRegion"
                :disabled="submitting"
                @update:model-value="updateHolidayRegion"
              />
            </div>
            <p class="type-secondary">
              {{ t('groups.create.region_step.description') }}
              <template v-if="regionAutoDetected">
                {{ t('groups.create.region_step.detected') }}
              </template>
            </p>
          </div>

          <BaseReveal :show="hasAbitur" class="mt-6">
            <GroupCreateSwitch
              v-model="wantsAbitur"
              :label="t('groups.settings.abitur.label')"
              :description="t('groups.settings.abitur.description')"
              :disabled="submitting"
            />
          </BaseReveal>

          <BaseReveal :show="rulesLoaded" class="mt-6">
            <GroupCreateSwitch
              v-model="limitsExams"
              :label="
                t('groups.settings.exam_limit.label', examLimit(groupType))
              "
              :description="t('groups.settings.exam_limit.description')"
              :disabled="submitting"
            />
          </BaseReveal>

          <GroupCreateSwitch
            v-model="daltonEnabled"
            class="mt-6"
            :label="t('groups.create.dalton')"
            :description="t('groups.settings.dalton.description')"
            :disabled="submitting"
          />
        </div>
      </div>
    </template>
  </BaseModal>
</template>
