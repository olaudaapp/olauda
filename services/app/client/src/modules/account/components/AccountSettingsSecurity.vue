<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, type RouteLocationNamedRaw } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import {
  Blocks,
  KeyRound,
  Link2,
  MonitorSmartphone,
  ShieldCheck,
} from '@lucide/vue';
import AccountSettingsSecurityMfa from './AccountSettingsSecurityMfa.vue';
import AccountSettingsSecurityAssistants from './AccountSettingsSecurityAssistants.vue';
import AccountSettingsSecurityConnections from './AccountSettingsSecurityConnections.vue';
import AccountSettingsSecuritySessions from './AccountSettingsSecuritySessions.vue';
import AccountSettingsSecurityPassword from './AccountSettingsSecurityPassword.vue';
import AccountSettingsSecurityPasskeys from './AccountSettingsSecurityPasskeys.vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import {
  connectedAgentsQuery,
  linkedProvidersQuery,
  mfaStatusQuery,
  passkeysQuery,
  sessionsQuery,
} from '@/modules/account/utils/accountQueries';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';

/** Matches the threshold in AccountSettingsSecurityMfa. */
const LOW_RECOVERY_CODES = 3;

const PROVIDER_NAMES: Record<string, string> = {
  google: 'Google',
  apple: 'Apple',
};

const route = useRoute();
const { t } = useI18n();
const userStore = useUserStore();

const subTab = computed(() => route.params.subTab as string | undefined);
const onOverview = computed(() => !subTab.value);

const passkeys = useQuery(
  computed(() => ({ ...passkeysQuery(), enabled: onOverview.value })),
);
const mfaStatus = useQuery(
  computed(() => ({
    ...mfaStatusQuery(),
    enabled: onOverview.value && userStore.mfaEnabled,
  })),
);
const linkedProviders = useQuery(
  computed(() => ({ ...linkedProvidersQuery(), enabled: onOverview.value })),
);
const connectedAgents = useQuery(
  computed(() => ({ ...connectedAgentsQuery(), enabled: onOverview.value })),
);
const sessions = useQuery(
  computed(() => ({ ...sessionsQuery(), enabled: onOverview.value })),
);

const passwordStatus = computed(() =>
  userStore.hasPassword
    ? t('account.password.set')
    : t('account.password.not_set'),
);

const passkeysStatus = computed(() => {
  const list = passkeys.data.value?.passkeys;
  return list ? t('account.passkeys.count', list.length) : '';
});

const twoFactorStatus = computed(() =>
  userStore.mfaEnabled
    ? t('account.two_factor.on')
    : t('account.two_factor.off'),
);

const recoveryCodesLow = computed(() => {
  if (!userStore.mfaEnabled) return false;
  const remaining = mfaStatus.data.value?.recoveryCodesLeft;
  return (
    remaining !== null &&
    remaining !== undefined &&
    remaining <= LOW_RECOVERY_CODES
  );
});

const linkedAccountsStatus = computed(() => {
  const list = linkedProviders.data.value;
  if (!list) return '';
  if (list.length === 0) return t('account.connected_accounts.none');
  return list
    .map((entry) => PROVIDER_NAMES[entry.provider] ?? entry.provider)
    .join(', ');
});

const assistantsStatus = computed(() => {
  const list = connectedAgents.data.value?.agents;
  return list ? t('account.ai_assistants.count', list.length) : '';
});

const sessionsStatus = computed(() => {
  const list = sessions.data.value?.sessions;
  return list ? t('account.sessions.count', list.length) : '';
});

function subTabRoute(id: string): RouteLocationNamedRaw {
  return { name: 'account-settings', params: { tab: 'security', subTab: id } };
}
</script>

<template>
  <div v-if="!subTab" class="list-bleed">
    <BaseList
      :icon="KeyRound"
      :label="t('account.password.title')"
      :value="passwordStatus"
      :to="subTabRoute('password')"
    />

    <BaseList
      :icon="passkeyIcon"
      :label="t('account.passkeys.title')"
      :to="subTabRoute('passkeys')"
    >
      <template v-if="passkeysStatus" #value>
        {{ passkeysStatus }}
      </template>
    </BaseList>

    <BaseList
      :icon="ShieldCheck"
      :label="t('account.two_factor.title')"
      :to="subTabRoute('two-factor')"
    >
      <template #value>
        <span class="inline-flex items-center gap-2">
          <span
            v-if="recoveryCodesLow"
            class="size-2 rounded-full bg-danger shrink-0"
            aria-hidden="true"
          />
          {{ twoFactorStatus }}
        </span>
      </template>
    </BaseList>

    <BaseList
      :icon="Link2"
      :label="t('account.connected_accounts.title')"
      :to="subTabRoute('connected-accounts')"
    >
      <template v-if="linkedAccountsStatus" #value>
        {{ linkedAccountsStatus }}
      </template>
    </BaseList>

    <BaseList
      :icon="Blocks"
      :label="t('account.ai_assistants.title')"
      :to="subTabRoute('ai-assistants')"
    >
      <template v-if="assistantsStatus" #value>
        {{ assistantsStatus }}
      </template>
    </BaseList>

    <BaseList
      :icon="MonitorSmartphone"
      :label="t('account.sessions.title')"
      :separator="false"
      :to="subTabRoute('sessions')"
    >
      <template v-if="sessionsStatus" #value>
        {{ sessionsStatus }}
      </template>
    </BaseList>
  </div>

  <AccountSettingsSecurityPassword v-else-if="subTab === 'password'" />

  <AccountSettingsSecurityPasskeys v-else-if="subTab === 'passkeys'" />

  <AccountSettingsSecurityMfa v-else-if="subTab === 'two-factor'" />

  <section
    v-else-if="subTab === 'connected-accounts'"
    class="flex flex-col gap-2"
  >
    <p class="type-prose">
      {{ t('account.connected_accounts.description') }}
    </p>
    <AccountSettingsSecurityConnections />
  </section>

  <AccountSettingsSecurityAssistants v-else-if="subTab === 'ai-assistants'" />

  <AccountSettingsSecuritySessions v-else-if="subTab === 'sessions'" />
</template>
