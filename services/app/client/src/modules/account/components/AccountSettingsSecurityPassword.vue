<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { KeyRound } from '@lucide/vue';
import { useToast } from '@/common/composables/useToast';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useSignInMethods } from '@/modules/account/composables/useSignInMethods';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useUserStore } from '@/modules/account/stores/useUserStore';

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
    <div class="flex items-center gap-2 p-3 mx-auto">
      <div
        class="flex items-center justify-center size-11"
        :class="hasPassword ? 'text-success' : 'text-on-ghost-muted'"
      >
        <KeyRound :size="32" />
      </div>
      <div class="flex flex-col">
        <span class="text-sm text-on-ghost-muted">
          {{ t('account.password.title') }}
        </span>
        <span
          class="text-base font-bold"
          :class="hasPassword ? 'text-on-ghost' : 'text-on-ghost-muted'"
        >
          {{
            hasPassword
              ? t('account.password.set')
              : t('account.password.not_set')
          }}
        </span>
      </div>
    </div>
    <p class="text-sm/relaxed text-on-ghost-muted m-0! font-sans">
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
      <p class="text-sm/relaxed text-on-ghost-muted m-0! font-sans">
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
