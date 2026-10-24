<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Check, Clock, Copy } from '@lucide/vue';
import AccountRecoveryCodes from './AccountRecoveryCodes.vue';
import { useTwoFactorSetup } from '@/modules/account/composables/useTwoFactorSetup';

const props = defineProps<{
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  done: [];
  cancel: [];
}>();

const COPIED_FEEDBACK_MS = 2000;

const { t } = useI18n();

const {
  setup,
  qrCodeUrl,
  formattedSecret,
  remainingTime,
  expired,
  code,
  loading,
  error,
  recoveryCodes,
  start,
  activate,
} = useTwoFactorSetup(props.handleFailure);

const step = ref<'scan' | 'code'>('scan');
const copied = ref(false);
const codeInput = useTemplateRef<{ focus: () => void }>('codeInput');

onMounted(start);

async function copySecret() {
  if (!setup.value) return;
  try {
    await navigator.clipboard.writeText(setup.value.secret);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, COPIED_FEEDBACK_MS);
  } catch {
    // The secret stays on screen to type off.
  }
}

async function goToCode() {
  step.value = 'code';
  await nextTick();
  codeInput.value?.focus();
}

async function restart() {
  step.value = 'scan';
  await start();
}
</script>

<template>
  <AccountRecoveryCodes
    v-if="recoveryCodes"
    :codes="recoveryCodes"
    @done="emit('done')"
  />

  <div v-else-if="!setup" class="flex flex-col gap-4">
    <div v-if="loading" class="flex justify-center py-6">
      <BaseSpinner />
    </div>
    <template v-else>
      <BaseFormContent :error="error" />
      <BaseRow justify="end">
        <BaseButton surface variant="ghost" @click="emit('cancel')">
          {{ t('common.actions.cancel') }}
        </BaseButton>
        <BaseButton variant="action" @click="start">
          {{ t('common.actions.retry') }}
        </BaseButton>
      </BaseRow>
    </template>
  </div>

  <div v-else-if="expired" class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{ t('account.errors.two_factor_setup_expired') }}
    </p>
    <BaseRow justify="end">
      <BaseButton surface variant="ghost" @click="emit('cancel')">
        {{ t('common.actions.cancel') }}
      </BaseButton>
      <BaseButton variant="action" :loading="loading" @click="restart">
        {{ t('account.actions.restart_setup') }}
      </BaseButton>
    </BaseRow>
  </div>

  <div v-else-if="step === 'scan'" class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{ t('account.two_factor.scan_description') }}
    </p>

    <div v-if="qrCodeUrl" class="flex justify-center mx-auto">
      <img
        :src="qrCodeUrl"
        :alt="t('account.two_factor.qr_code')"
        class="w-50 h-50 rounded-md"
      />
    </div>

    <div class="flex flex-col gap-2 items-center">
      <p class="text-sm text-on-ghost-muted m-0!">
        {{ t('account.two_factor.manual') }}
      </p>
      <div
        class="flex items-center gap-2 p-1 bg-surface border border-ghost-border shadow-input rounded-lg"
      >
        <code
          class="font-mono text-sm text-on-ghost tracking-[4px] pl-2 py-1.5"
          >{{ formattedSecret }}</code
        >
        <BaseButton
          variant="ghost"
          size="sm"
          :icon="copied ? Check : Copy"
          :aria-label="
            copied ? t('common.states.copied') : t('common.actions.copy')
          "
          @click="copySecret"
        />
      </div>
    </div>

    <div
      class="flex items-center justify-center gap-1.5 text-sm text-on-ghost-muted"
    >
      <Clock :size="16" />
      <span>{{
        t('account.two_factor.valid_for', { time: remainingTime })
      }}</span>
    </div>

    <BaseRow justify="end">
      <BaseButton surface variant="ghost" @click="emit('cancel')">
        {{ t('common.actions.cancel') }}
      </BaseButton>
      <BaseButton variant="action" @click="goToCode">
        {{ t('common.actions.next') }}
      </BaseButton>
    </BaseRow>
  </div>

  <BaseForm
    v-else
    :submit="activate"
    :cancel="() => (step = 'scan')"
    :loading="loading"
    :requirement="code.length === 6"
    :error="error"
  >
    <template #content>
      <p class="m-0! text-sm/relaxed text-on-ghost-muted">
        {{ t('account.two_factor.enter_code_description') }}
      </p>
      <BaseCodeInput
        id="two-factor-setup-code"
        ref="codeInput"
        v-model="code"
        :aria-label="t('auth.fields.code')"
        :invalid="!!error"
        @input="error = ''"
        @complete="activate"
      />
    </template>

    <template #cancel-text>{{ t('common.actions.back') }}</template>

    <template #action-text>{{ t('account.actions.turn_on') }}</template>
  </BaseForm>
</template>
