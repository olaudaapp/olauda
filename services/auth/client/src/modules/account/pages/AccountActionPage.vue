<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { until } from '@vueuse/core';
import { useToast } from '@/common/composables/useToast';
import AccountConfirm from '@/modules/account/components/AccountConfirm.vue';
import AccountEmailForm from '@/modules/account/components/AccountEmailForm.vue';
import { isConfirmIntent, type ConfirmIntent } from '@/modules/account/types';
import AccountPasskeyForm from '@/modules/account/components/AccountPasskeyForm.vue';
import AccountPasswordForm from '@/modules/account/components/AccountPasswordForm.vue';
import AccountProviderLink from '@/modules/account/components/AccountProviderLink.vue';
import AccountRecoveryCodesRenewal from '@/modules/account/components/AccountRecoveryCodesRenewal.vue';
import AccountTwoFactorSetup from '@/modules/account/components/AccountTwoFactorSetup.vue';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import type { Provider } from '@/api/schema';
import { providerResult } from '@/modules/account/utils/providerResult';

/**
 * The reasons a round trip to a provider comes back with that the user can
 * act on. Any other reason is a failure on the way and gets the step's own
 * message.
 */
const REASON_KEYS: Record<Provider, Partial<Record<string, string>>> = {
  google: {
    account_taken: 'auth.errors.google_account_taken',
    provider_already_linked: 'account.errors.google_already_linked',
    account_mismatch: 'account.errors.google_account_mismatch',
  },
  apple: {
    account_taken: 'auth.errors.apple_account_taken',
    provider_already_linked: 'account.errors.apple_already_linked',
    account_mismatch: 'account.errors.apple_account_mismatch',
  },
};

/** What failed when the provider gave no reason the user can act on. */
const FAILURE_KEYS: Record<Provider, { link: string; confirm: string }> = {
  google: {
    link: 'account.errors.link_google',
    confirm: 'account.errors.confirm_with_google',
  },
  apple: {
    link: 'account.errors.link_apple',
    confirm: 'account.errors.confirm_with_apple',
  },
};

// The user went back at the provider, which is their choice and no error.
const CANCELLED = 'access_denied';
// The action ended or its confirmation lapsed while the user was at the
// provider; the reloaded page shows which, with the step that follows.
const SESSION_EXPIRED = 'session_expired';
const INTENT_STORAGE_KEY = 'olauda:confirm-intent';

function readStoredIntent(): ConfirmIntent | null {
  try {
    const stored = sessionStorage.getItem(INTENT_STORAGE_KEY);
    return stored && isConfirmIntent(stored) ? stored : null;
  } catch {
    return null;
  }
}

function storeIntent(intent: ConfirmIntent | null): void {
  try {
    if (intent) sessionStorage.setItem(INTENT_STORAGE_KEY, intent);
    else sessionStorage.removeItem(INTENT_STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: generic confirmation copy still works.
  }
}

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

const queryIntent =
  typeof route.query.intent === 'string' && isConfirmIntent(route.query.intent)
    ? route.query.intent
    : null;
const returnedFromProvider = Boolean(providerResult(route.query));
// Keep the intent across a Google/Apple confirmation round trip, and clear it
// when a fresh action opens without one.
const confirmIntent = ref<ConfirmIntent | null>(
  queryIntent ?? (returnedFromProvider ? readStoredIntent() : null),
);
if (queryIntent) storeIntent(queryIntent);
else if (!returnedFromProvider) storeIntent(null);

const title = computed(() => {
  const action = state.value?.action;
  if (!action) return '';
  if (action !== 'password') return t(`account.titles.${action}`);
  return state.value?.methods.password
    ? t('account.password.change.title')
    : t('account.password.set_up.title');
});

const confirming = computed(
  () => !!state.value?.confirmationDue || !!state.value?.secondFactorDueAfter,
);

const done = () => {
  storeIntent(null);
  void exit('done');
};
const cancel = () => {
  storeIntent(null);
  void exit('cancelled');
};

watch(expired, (isExpired) => {
  if (isExpired) {
    storeIntent(null);
    void router.replace({ name: 'account-action-expired' });
  }
});

// Confirming who the user is was the whole action; any other one goes on
// to its own step.
watch(
  () => state.value?.action === 'confirm' && !confirming.value,
  (confirmed) => {
    if (confirmed) done();
  },
  { immediate: true },
);

async function confirmed(): Promise<void> {
  if (state.value?.action === 'confirm') done();
  else await reload();
}

// Display hints and provider results come in the query, which are read once
// and then dropped from the address.
onMounted(async () => {
  const result = providerResult(route.query);
  if (Object.keys(route.query).length > 0) {
    await router.replace({ query: {} });
  }
  if (!result) return;

  if (result.kind === 'linked') {
    done();
  } else if (result.kind === 'error' && result.reason === CANCELLED) {
    await until(loading).toBe(false);
    // Going back at Google/Apple during a link returns straight to Olauda
    // instead of stranding the user on an interstitial button.
    if (state.value?.action === result.provider && !confirming.value) {
      cancel();
    }
  } else if (result.kind === 'error' && result.reason !== SESSION_EXPIRED) {
    // Which step failed is known only once the action has loaded.
    await until(loading).toBe(false);
    const failures = FAILURE_KEYS[result.provider];
    const fallback =
      state.value?.action === result.provider && !confirming.value
        ? failures.link
        : failures.confirm;
    useToast().error(
      t(
        (result.reason && REASON_KEYS[result.provider][result.reason]) ||
          fallback,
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
        <!-- Smaller on phones, where the longest German word would not fit. -->
        <h1 class="text-center! text-balance max-xs:text-2xl/7!">
          {{ title }}
        </h1>
        <p class="text-sm text-on-ghost-muted mt-2!">{{ state.email }}</p>
      </div>

      <AccountConfirm
        v-if="confirming"
        :state="state"
        :intent="state.action === 'confirm' ? confirmIntent : null"
        :handle-failure="expiredOn"
        @confirmed="confirmed"
        @cancel="cancel"
      />
      <AccountEmailForm
        v-else-if="state.action === 'email'"
        :state="state"
        :handle-failure="expiredOn"
        @unconfirmed="reload"
        @done="done"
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
        :auto-link="!returnedFromProvider"
        @cancel="cancel"
      />
    </template>
  </div>
</template>
