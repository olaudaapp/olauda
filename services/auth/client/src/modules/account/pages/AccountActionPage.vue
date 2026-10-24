<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import type { IdentityProvider } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import AccountConfirm from '@/modules/account/components/AccountConfirm.vue';
import AccountPasskeyForm from '@/modules/account/components/AccountPasskeyForm.vue';
import AccountPasswordForm from '@/modules/account/components/AccountPasswordForm.vue';
import AccountProviderLink from '@/modules/account/components/AccountProviderLink.vue';
import AccountRecoveryCodesRenewal from '@/modules/account/components/AccountRecoveryCodesRenewal.vue';
import AccountTwoFactorSetup from '@/modules/account/components/AccountTwoFactorSetup.vue';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { providerResult } from '@/modules/account/utils/providerResult';

/**
 * What a failed round trip to a provider tells: the reasons the user can act
 * on, and otherwise the step's own message.
 */
const FAILURE_KEYS: Record<
  IdentityProvider,
  { link: string; confirm: string; reasons: Partial<Record<string, string>> }
> = {
  google: {
    link: 'account.errors.link_google',
    confirm: 'account.errors.confirm_with_google',
    reasons: {
      google_account_taken: 'auth.errors.google_account_taken',
      provider_already_linked: 'account.errors.google_already_linked',
      google_account_mismatch: 'account.errors.google_account_mismatch',
    },
  },
  apple: {
    link: 'account.errors.link_apple',
    confirm: 'account.errors.confirm_with_apple',
    reasons: {
      apple_account_taken: 'auth.errors.apple_account_taken',
      provider_already_linked: 'account.errors.apple_already_linked',
      apple_account_mismatch: 'account.errors.apple_account_mismatch',
    },
  },
};

// The user cancelled at the provider, which is their choice and no error.
const CANCELLED = 'access_denied';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const {
  state,
  loading,
  expired,
  loadFailed,
  reload,
  leaving,
  exit,
  expiredOn,
} = useAccountAction();

const title = computed(() => {
  const action = state.value?.action;
  if (!action) return '';
  if (action !== 'password') return t(`account.titles.${action}`);
  return state.value?.methods.password
    ? t('account.password.change.title')
    : t('account.password.set_up.title');
});

const confirming = computed(
  () => !!state.value?.confirmationDue || !!state.value?.secondFactorDue,
);

const done = () => void exit('done');
const cancel = () => void exit('cancelled');

watch(expired, (isExpired) => {
  if (isExpired) void router.replace({ name: 'account-action-expired' });
});

// Confirming who the user is was the whole action; any other one goes on
// to its own step.
watch(
  () => state.value?.action === 'confirm' && !confirming.value,
  (confirmed) => {
    if (confirmed) done();
  },
);

async function confirmed(): Promise<void> {
  if (state.value?.action === 'confirm') done();
  else await reload();
}

// The provider brings its result back in the query, which is read once and
// then dropped from the address.
onMounted(async () => {
  const result = providerResult(route.query);
  if (!result) return;
  await router.replace({ query: {} });

  if (result.kind === 'linked') {
    done();
  } else if (result.kind === 'error' && result.reason !== CANCELLED) {
    const keys = FAILURE_KEYS[result.provider];
    const linking =
      state.value?.action === result.provider && !confirming.value;
    useToast().error(
      t(
        (result.reason && keys.reasons[result.reason]) ||
          (linking ? keys.link : keys.confirm),
      ),
    );
  }
});
</script>

<template>
  <div class="w-full max-w-105">
    <div v-if="loading || leaving" class="flex justify-center py-12">
      <BaseSpinner />
    </div>

    <BaseEmptyState v-else-if="loadFailed && !expired" :primary-action="reload">
      {{ t('account.errors.load') }}
      <template #primary-action-label>{{ t('common.actions.retry') }}</template>
    </BaseEmptyState>

    <template v-else-if="state">
      <div class="text-center mb-6">
        <h1 class="text-center!">{{ title }}</h1>
        <p class="text-sm text-on-ghost-muted mt-1!">{{ state.email }}</p>
      </div>

      <AccountConfirm
        v-if="confirming"
        :state="state"
        :handle-failure="expiredOn"
        @confirmed="confirmed"
        @cancel="cancel"
      />
      <AccountPasswordForm
        v-else-if="state.action === 'password'"
        :state="state"
        :handle-failure="expiredOn"
        @done="done"
        @cancel="cancel"
      />
      <AccountTwoFactorSetup
        v-else-if="state.action === 'two-factor'"
        :handle-failure="expiredOn"
        @done="done"
        @cancel="cancel"
      />
      <AccountRecoveryCodesRenewal
        v-else-if="state.action === 'recovery-codes'"
        :handle-failure="expiredOn"
        @done="done"
        @cancel="cancel"
      />
      <AccountPasskeyForm
        v-else-if="state.action === 'passkey'"
        :handle-failure="expiredOn"
        @done="done"
        @cancel="cancel"
      />
      <AccountProviderLink
        v-else-if="state.action === 'google' || state.action === 'apple'"
        :state="state"
        :provider="state.action"
        @cancel="cancel"
      />
    </template>
  </div>
</template>
