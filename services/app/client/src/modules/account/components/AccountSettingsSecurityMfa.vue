<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlertTriangle, LifeBuoy, ShieldCheck, ShieldOff } from '@lucide/vue';
import { useMfaSettings } from '@/modules/auth/composables/useMfaSettings';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/** Below this many unused codes, the user is nudged to create new ones. */
const LOW_RECOVERY_CODES = 3;

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();

const {
  statusLoaded,
  statusLoadFailed,
  reloadStatus,
  mfaEnabled,
  recoveryCodesLeft,
  deactivateMfa,
} = useMfaSettings();
const { running, run } = useAccountAction();

const turningOff = ref(false);
const busy = computed(() => turningOff.value || !!running.value);

const recoveryCodesLow = computed(
  () =>
    recoveryCodesLeft.value !== null &&
    recoveryCodesLeft.value <= LOW_RECOVERY_CODES,
);

async function regenerateRecoveryCodes() {
  const confirmed = await confirmModal.ask({
    title: t('account.recovery_codes.confirm_regenerate.title'),
    content: t('account.recovery_codes.confirm_regenerate.description'),
    submitText: t('account.actions.regenerate_recovery_codes'),
    danger: true,
  });
  if (!confirmed) return;
  await run('recovery-codes');
}

async function deactivate() {
  const confirmed = await confirmModal.ask({
    title: t('account.two_factor.confirm_turn_off.title'),
    content: t('account.two_factor.confirm_turn_off.description'),
    submitText: t('common.actions.turn_off'),
    danger: true,
  });
  if (!confirmed) return;

  turningOff.value = true;
  const result = await deactivateMfa();
  turningOff.value = false;

  if (!result.ok && result.error) toast.error(result.error);
}
</script>

<template>
  <BaseFormContent>
    <div v-if="statusLoadFailed" class="flex justify-center">
      <BaseButton variant="ghost" @click="reloadStatus">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>

    <div v-else-if="!statusLoaded" class="flex items-center gap-2 p-3 mx-auto">
      <BaseSkeleton width="11" height="11" class="shrink-0" />
      <div class="flex flex-col gap-2">
        <BaseSkeleton width="32" height="4" />
        <BaseSkeleton width="12" height="4" />
      </div>
    </div>

    <template v-else>
      <div class="flex items-center gap-2 p-3 mx-auto">
        <div
          class="flex items-center justify-center size-11"
          :class="mfaEnabled ? 'text-success' : 'text-on-ghost-muted'"
        >
          <component :is="mfaEnabled ? ShieldCheck : ShieldOff" :size="32" />
        </div>
        <div class="flex flex-col">
          <span class="text-sm text-on-ghost-muted">{{
            t('account.two_factor.title')
          }}</span>
          <span
            class="text-base font-bold"
            :class="mfaEnabled ? 'text-on-ghost' : 'text-on-ghost-muted'"
          >
            {{
              mfaEnabled
                ? t('account.two_factor.on')
                : t('account.two_factor.off')
            }}
          </span>
        </div>
      </div>
      <p class="text-sm/relaxed text-on-ghost-muted m-0! font-sans">
        {{ t('account.two_factor.description') }}
      </p>

      <BaseButton
        v-if="!mfaEnabled"
        :loading="running === 'two-factor'"
        :disabled="busy"
        variant="action"
        full
        @click="run('two-factor')"
      >
        {{ t('common.actions.turn_on') }}
      </BaseButton>

      <template v-else>
        <div
          class="flex gap-3 p-3 px-4 rounded-lg border"
          :class="
            recoveryCodesLow
              ? 'bg-danger-hover border-danger text-danger'
              : 'bg-surface border-ghost-border text-on-ghost-muted'
          "
        >
          <component
            :is="recoveryCodesLow ? AlertTriangle : LifeBuoy"
            :size="20"
            class="flex-shrink-0 my-auto"
          />
          <p class="m-0! text-sm/[1.4] text-on-ghost">
            {{
              t(
                'account.recovery_codes.remaining',
                { count: recoveryCodesLeft ?? 0 },
                recoveryCodesLeft ?? 0,
              )
            }}
          </p>
        </div>

        <BaseButton
          :loading="running === 'recovery-codes'"
          :disabled="busy"
          full
          @click="regenerateRecoveryCodes"
        >
          {{ t('account.actions.regenerate_recovery_codes') }}
        </BaseButton>

        <BaseButton
          :loading="turningOff"
          :disabled="busy"
          variant="danger"
          full
          @click="deactivate"
        >
          {{ t('common.actions.turn_off') }}
        </BaseButton>
      </template>
    </template>
  </BaseFormContent>
</template>
