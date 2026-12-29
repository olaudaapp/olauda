<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, type RouteLocationNamedRaw } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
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
import {
  areRecoveryCodesLow,
  PROVIDER_NAMES,
} from '@/modules/account/utils/security';
import {
  SECURITY_SETTINGS_PAGES,
  type SecuritySettingsPage,
} from '@/modules/account/utils/settingsPages';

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

const recoveryCodesLow = computed(
  () =>
    userStore.mfaEnabled &&
    areRecoveryCodesLow(mfaStatus.data.value?.recoveryCodesLeft),
);

const linkedAccountsStatus = computed(() => {
  const list = linkedProviders.data.value;
  if (!list) return '';
  return list.length > 0
    ? list
        .map(({ provider }) => PROVIDER_NAMES[provider] ?? provider)
        .join(', ')
    : t('account.connected_accounts.none');
});

/** Says nothing until the list is known. */
const countOf = (key: string, list: readonly unknown[] | undefined) =>
  list ? t(key, list.length) : '';

const statuses = computed<Record<SecuritySettingsPage, string>>(() => ({
  password: userStore.hasPassword
    ? t('account.password.set')
    : t('account.password.not_set'),
  passkeys: countOf('account.passkeys.count', passkeys.data.value?.passkeys),
  'two-factor': userStore.mfaEnabled
    ? t('account.two_factor.on')
    : t('account.two_factor.off'),
  'connected-accounts': linkedAccountsStatus.value,
  'ai-assistants': countOf(
    'account.ai_assistants.count',
    connectedAgents.data.value?.agents,
  ),
  sessions: countOf('account.sessions.count', sessions.data.value?.sessions),
}));

function subTabRoute(id: string): RouteLocationNamedRaw {
  return { name: 'account-settings', params: { tab: 'security', subTab: id } };
}
</script>

<template>
  <div v-if="!subTab" class="list-bleed">
    <BaseList
      v-for="(page, index) in SECURITY_SETTINGS_PAGES"
      :key="page.subTab"
      :icon="page.icon"
      :label="t(page.label)"
      :value="statuses[page.subTab]"
      :separator="index !== SECURITY_SETTINGS_PAGES.length - 1"
      :to="subTabRoute(page.subTab)"
    >
      <template v-if="page.subTab === 'two-factor'" #value>
        <span class="inline-flex items-center gap-2">
          <span
            v-if="recoveryCodesLow"
            class="size-2 rounded-full bg-danger shrink-0"
            aria-hidden="true"
          />
          {{ statuses[page.subTab] }}
        </span>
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
