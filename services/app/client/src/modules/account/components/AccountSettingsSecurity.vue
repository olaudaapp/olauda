<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, type RouteLocationNamedRaw } from 'vue-router';
import { useI18n } from 'vue-i18n';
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
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';

const route = useRoute();
const { t } = useI18n();

const subTab = computed(() => route.params.subTab as string | undefined);

function subTabRoute(id: string): RouteLocationNamedRaw {
  return { name: 'account-settings', params: { tab: 'security', subTab: id } };
}
</script>

<template>
  <div v-if="!subTab" class="flex flex-col max-w-200 mx-auto max-md:-mx-6">
    <BaseList :to="subTabRoute('password')">
      <template #icon>
        <KeyRound :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.password.title') }}
      </template>
    </BaseList>

    <BaseList :to="subTabRoute('passkeys')">
      <template #icon>
        <component :is="passkeyIcon" :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.passkeys.title') }}
      </template>
    </BaseList>

    <BaseList :to="subTabRoute('two-factor')">
      <template #icon>
        <ShieldCheck :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.two_factor.title') }}
      </template>
    </BaseList>

    <BaseList :to="subTabRoute('connected-accounts')">
      <template #icon>
        <Link2 :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.connected_accounts.title') }}
      </template>
    </BaseList>

    <BaseList :to="subTabRoute('ai-assistants')">
      <template #icon>
        <Blocks :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.ai_assistants.title') }}
      </template>
    </BaseList>

    <BaseList :separator="false" :to="subTabRoute('sessions')">
      <template #icon>
        <MonitorSmartphone :size="20" :stroke-width="1.8" />
      </template>
      <template #label>
        {{ t('account.sessions.title') }}
      </template>
    </BaseList>
  </div>

  <section v-else-if="subTab === 'password'" class="max-w-160">
    <AccountSettingsSecurityPassword />
  </section>

  <section v-else-if="subTab === 'passkeys'" class="max-w-160">
    <AccountSettingsSecurityPasskeys />
  </section>

  <section v-else-if="subTab === 'two-factor'" class="max-w-160">
    <AccountSettingsSecurityMfa />
  </section>

  <section
    v-else-if="subTab === 'connected-accounts'"
    class="flex flex-col gap-2 max-w-160"
  >
    <p class="text-sm/relaxed text-on-ghost-muted m-0!">
      {{ t('account.connected_accounts.description') }}
    </p>
    <AccountSettingsSecurityConnections />
  </section>

  <section v-else-if="subTab === 'ai-assistants'" class="max-w-160">
    <AccountSettingsSecurityAssistants />
  </section>

  <section v-else-if="subTab === 'sessions'" class="max-w-160">
    <AccountSettingsSecuritySessions />
  </section>
</template>
