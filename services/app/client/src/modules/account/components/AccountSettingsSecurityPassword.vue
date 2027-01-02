<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { PasswordIcon } from '@/common/icons';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useSignInMethods } from '@/modules/account/composables/useSignInMethods';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import AccountSecurityStatus from '@/modules/account/components/AccountSecurityStatus.vue';

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();
const { hasPassword } = storeToRefs(useUserStore());
const { removing, canRemovePassword, removePassword } = useSignInMethods();
const { running, run } = useAccountAction();

async function confirmRemovePassword() {
  const confirmed = await confirmModal.ask({
    title: t('account.password.confirm_remove.title'),
    content: t('account.password.confirm_remove.description'),
    submitText: t('account.actions.remove_password'),
    danger: true,
  });
  if (!confirmed) return;

  const result = await removePassword();
  if (!result.ok && result.error) toast.error(result.error);
}
</script>

<template>
  <BaseFormContent>
    <AccountSecurityStatus
      :icon="PasswordIcon"
      :label="t('account.password.title')"
      :value="t(`account.password.${hasPassword ? 'set' : 'not_set'}`)"
      :protected="hasPassword"
    />
    <p class="type-prose">
      {{
        hasPassword
          ? t('account.password.description')
          : t('account.password.description_unset')
      }}
    </p>

    <BaseButton
      variant="action"
      full
      :loading="running === 'password'"
      :disabled="!!running"
      @click="run('password')"
    >
      {{
        hasPassword
          ? t('account.actions.change_password')
          : t('account.actions.set_password')
      }}
    </BaseButton>

    <template v-if="hasPassword && canRemovePassword">
      <p class="type-prose">
        {{ t('account.password.remove.description') }}
      </p>
      <BaseButton
        variant="danger"
        full
        :disabled="removing"
        @click="confirmRemovePassword"
      >
        {{ t('account.actions.remove_password') }}
      </BaseButton>
    </template>
  </BaseFormContent>
</template>
